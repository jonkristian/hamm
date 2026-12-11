import { asc, eq, inArray } from 'drizzle-orm';
import { db } from './db';
import {
	cards,
	columns,
	groups,
	layouts,
	settings,
	type Card,
	type Column,
	type Layout,
	type NewCard,
	type NewColumn,
	type NewGroup,
	type Settings
} from './db/schema';
import type {
	AdminSettings,
	Align,
	CardView,
	ColumnView,
	Gap,
	GroupView,
	Justify,
	LayoutView,
	PublicSettings
} from '$lib/types';
import { emitConfigChanged } from './events';
import { CARD_SCHEMAS, type Field } from '$lib/cardSchemas';
import type { ComponentName } from '$lib/types';

const SETTINGS_ID = 1;

// ── Settings ────────────────────────────────────────────────────────────────

export function getSettings(): Settings {
	const existing = db.select().from(settings).where(eq(settings.id, SETTINGS_ID)).get();
	if (existing) return existing;
	db.insert(settings).values({ id: SETTINGS_ID }).run();
	return db.select().from(settings).where(eq(settings.id, SETTINGS_ID)).get()!;
}

export function updateSettings(patch: Partial<Omit<Settings, 'id' | 'updatedAt'>>): Settings {
	getSettings();
	db.update(settings).set(patch).where(eq(settings.id, SETTINGS_ID)).run();
	return db.select().from(settings).where(eq(settings.id, SETTINGS_ID)).get()!;
}

export function getPublicSettings(): PublicSettings {
	const s = getSettings();
	return {
		locale: s.locale,
		theme: s.theme,
		go2rtcUrl: s.go2rtcUrl,
		activeLayoutId: resolveActiveLayoutId()
	};
}

export function getAdminSettings(): AdminSettings {
	const s = getSettings();
	return {
		haUrl: s.haUrl,
		haPort: s.haPort,
		haTls: s.haTls,
		haToken: s.haToken,
		go2rtcUrl: s.go2rtcUrl,
		locale: s.locale,
		theme: s.theme,
		commandToken: s.commandToken
	};
}

/** The shared secret guarding the /api/command webhook surface; '' = open. */
export function getCommandToken(): string {
	return getSettings().commandToken;
}

// ── Layouts ─────────────────────────────────────────────────────────────────

export function listLayouts(): LayoutView[] {
	return db
		.select()
		.from(layouts)
		.orderBy(asc(layouts.position))
		.all()
		.map((l) => ({ id: l.id, name: l.name, position: l.position }));
}

export function createLayout(name = 'Layout'): Layout {
	const maxPos = listLayouts().reduce((m, l) => Math.max(m, l.position), -1);
	const created = db
		.insert(layouts)
		.values({ name, position: maxPos + 1 })
		.returning()
		.get();
	emitConfigChanged('cards');
	return created;
}

export function updateLayout(
	id: string,
	patch: Partial<Pick<Layout, 'name' | 'position'>>
): Layout | undefined {
	db.update(layouts).set(patch).where(eq(layouts.id, id)).run();
	emitConfigChanged('cards');
	return db.select().from(layouts).where(eq(layouts.id, id)).get();
}

export function deleteLayout(id: string): void {
	db.transaction((tx) => {
		// Delete the rows first. schema.ts declares groups.layoutId as ON DELETE
		// CASCADE, but the column was added by migration 0002 as a plain
		// `REFERENCES layouts(id)` — and SQLite fixes a foreign key at table
		// creation, so every database built from that migration reports NO ACTION
		// however the schema reads today. With `pragma foreign_keys = ON`, deleting
		// a layout that still had rows raised a constraint error and surfaced as a
		// 500. Columns and cards do cascade properly from groups.
		tx.delete(groups).where(eq(groups.layoutId, id)).run();
		tx.delete(layouts).where(eq(layouts.id, id)).run();
	});
	// If the active layout was deleted, fall back to the first remaining one.
	const s = getSettings();
	if (s.activeLayoutId === id) {
		const first = listLayouts()[0];
		updateSettings({ activeLayoutId: first?.id ?? null });
	}
	emitConfigChanged('cards');
	emitConfigChanged('settings');
}

/** The layout the mirror shows. Manual pointer now; triggers will extend here. */
export function resolveActiveLayoutId(): string | null {
	const s = getSettings();
	if (s.activeLayoutId) return s.activeLayoutId;
	return listLayouts()[0]?.id ?? null;
}

export function setActiveLayout(id: string): void {
	updateSettings({ activeLayoutId: id });
	emitConfigChanged('settings');
}

/**
 * Advance the mirror's active layout one step through the bar's order, wrapping
 * around, and return the layout now shown. Backs the /api/command webhook so a
 * physical button can cycle layouts. Returns null when there are no layouts.
 */
export function cycleActiveLayout(dir: 'next' | 'prev'): LayoutView | null {
	const list = listLayouts(); // ordered by position
	if (list.length === 0) return null;
	const activeId = resolveActiveLayoutId();
	const at = list.findIndex((l) => l.id === activeId);
	const idx = at === -1 ? 0 : at;
	const n = list.length;
	const target = list[dir === 'next' ? (idx + 1) % n : (idx - 1 + n) % n];
	setActiveLayout(target.id); // emits 'settings' → SSE → the glass switches live
	return target;
}

// ── Reads ─────────────────────────────────────────────────────────────────

function cardToView(c: Card): CardView {
	return {
		id: c.id,
		key: c.key,
		columnId: c.columnId,
		component: c.component,
		position: c.position,
		enabled: c.enabled,
		config: c.config
	};
}

function columnToView(col: Column, cards: Card[]): ColumnView {
	return {
		id: col.id,
		position: col.position,
		align: col.align as Align,
		gap: col.gap as Gap,
		width: col.width,
		grow: col.grow,
		cards: cards
			.filter((c) => c.columnId === col.id)
			.sort((a, b) => a.position - b.position)
			.map(cardToView)
	};
}

/** One layout's rows → columns → cards, ordered. */
export function getGroupViews(layoutId: string): GroupView[] {
	const gs = db
		.select()
		.from(groups)
		.where(eq(groups.layoutId, layoutId))
		.orderBy(asc(groups.position))
		.all();
	const cols = db.select().from(columns).orderBy(asc(columns.position)).all();
	const allCards = db.select().from(cards).all();
	return gs.map((g) => ({
		id: g.id,
		position: g.position,
		label: g.label,
		justify: g.justify as Justify,
		align: g.align as Align,
		gap: g.gap as Gap,
		wrap: g.wrap,
		grow: g.grow,
		columns: cols.filter((col) => col.groupId === g.id).map((col) => columnToView(col, allCards))
	}));
}

export function getActiveLayoutView(): GroupView[] {
	const id = resolveActiveLayoutId();
	return id ? getGroupViews(id) : [];
}

export function getLayoutView(layoutId: string): GroupView[] {
	return getGroupViews(layoutId);
}

/**
 * Walk a card's schema for `entity` fields and collect what they point at,
 * recursing into `entities` lists. Reading the schema rather than a hardcoded
 * pair of keys means a new entity option on any card is streamed to the mirror
 * the moment it's declared — miss it and that card silently never updates.
 */
function collectEntityIds(fields: Field[], cfg: Record<string, unknown>, into: Set<string>): void {
	for (const field of fields) {
		if (field.type === 'entity') {
			const value = cfg[field.key];
			if (typeof value === 'string' && value) into.add(value);
		} else if (field.type === 'entities') {
			const list = cfg[field.key];
			if (!Array.isArray(list)) continue;
			for (const entry of list) {
				if (entry && typeof entry === 'object') {
					collectEntityIds(field.fields, entry as Record<string, unknown>, into);
				}
			}
		}
	}
}

/** Every entity_id referenced by any card, via that card's option schema. */
export function getReferencedEntityIds(): Set<string> {
	const ids = new Set<string>();
	for (const c of db.select().from(cards).all()) {
		const cfg = c.config as Record<string, unknown>;
		const schema = CARD_SCHEMAS[c.component as ComponentName];
		if (schema) collectEntityIds(schema, cfg, ids);
		// Belt and braces for a config whose component no longer has a schema.
		if (typeof cfg.entity_id === 'string') ids.add(cfg.entity_id);
	}
	return ids;
}

/** A card in a whole-layout save. `id` absent or `new-…` = insert; else update. */
export interface SaveCard {
	id?: string;
	key: string | null;
	component: string;
	enabled: boolean;
	config: Record<string, unknown>;
}
/** A column in a whole-layout save. `id` absent or `new-…` = insert; else update. */
export interface SaveColumn {
	id?: string;
	align: Align;
	gap: Gap;
	width: number;
	grow: boolean;
	cards: SaveCard[];
}
/** A row in a whole-layout save. `groupId` absent or `new-…` = insert; else update. */
export interface SaveRow {
	groupId?: string;
	label: string | null;
	justify: Justify;
	align: Align;
	gap: Gap;
	wrap: boolean;
	grow: boolean;
	columns: SaveColumn[];
}

/**
 * Publish a complete draft layout tree in one transaction: update-in-place every
 * group/column/card that still exists (preserving ids), insert those marked new
 * (`new-…` or no id), and delete every existing node the tree no longer contains.
 * This is the single write behind the admin's Save button.
 */
export function saveLayout(layoutId: string, rows: SaveRow[]): void {
	const isNew = (id?: string) => !id || id.startsWith('new-');
	db.transaction((tx) => {
		const exGroups = tx.select().from(groups).where(eq(groups.layoutId, layoutId)).all();
		const exGroupIds = exGroups.map((g) => g.id);
		const exColumns = exGroupIds.length
			? tx.select().from(columns).where(inArray(columns.groupId, exGroupIds)).all()
			: [];
		const exColIds = exColumns.map((c) => c.id);
		const exCards = exColIds.length
			? tx.select().from(cards).where(inArray(cards.columnId, exColIds)).all()
			: [];
		const exGroupSet = new Set(exGroupIds);
		const exColSet = new Set(exColIds);
		const exCardSet = new Set(exCards.map((c) => c.id));

		const keptGroups = new Set<string>();
		const keptColumns = new Set<string>();
		const keptCards = new Set<string>();

		rows.forEach((row, ri) => {
			const gVals = {
				layoutId,
				position: ri,
				label: row.label,
				justify: row.justify,
				align: row.align,
				gap: row.gap,
				wrap: row.wrap,
				grow: row.grow
			};
			let groupId: string;
			if (!isNew(row.groupId) && exGroupSet.has(row.groupId!)) {
				groupId = row.groupId!;
				tx.update(groups).set(gVals).where(eq(groups.id, groupId)).run();
			} else {
				groupId = tx.insert(groups).values(gVals).returning().get().id;
			}
			keptGroups.add(groupId);

			row.columns.forEach((col, ci) => {
				const cVals = {
					groupId,
					position: ci,
					align: col.align,
					gap: col.gap,
					width: col.width,
					grow: col.grow
				};
				let columnId: string;
				if (!isNew(col.id) && exColSet.has(col.id!)) {
					columnId = col.id!;
					tx.update(columns).set(cVals).where(eq(columns.id, columnId)).run();
				} else {
					columnId = tx.insert(columns).values(cVals).returning().get().id;
				}
				keptColumns.add(columnId);

				col.cards.forEach((card, cardIdx) => {
					const cardVals = {
						columnId,
						position: cardIdx,
						key: card.key,
						component: card.component,
						enabled: card.enabled,
						config: card.config
					};
					if (!isNew(card.id) && exCardSet.has(card.id!)) {
						tx.update(cards).set(cardVals).where(eq(cards.id, card.id!)).run();
						keptCards.add(card.id!);
					} else {
						keptCards.add(tx.insert(cards).values(cardVals).returning().get().id);
					}
				});
			});
		});

		// Delete removed nodes, children first (belt-and-suspenders vs FK cascade).
		for (const c of exCards)
			if (!keptCards.has(c.id)) tx.delete(cards).where(eq(cards.id, c.id)).run();
		for (const c of exColumns)
			if (!keptColumns.has(c.id)) tx.delete(columns).where(eq(columns.id, c.id)).run();
		for (const g of exGroups)
			if (!keptGroups.has(g.id)) tx.delete(groups).where(eq(groups.id, g.id)).run();
	});
	emitConfigChanged('cards');
}

// ── Import / export ───────────────────────────────────────────────────────

interface ExportColumn {
	align: Align;
	gap: Gap;
	width: number;
	grow: boolean;
	cards: {
		key: string | null;
		component: string;
		enabled: boolean;
		config: Record<string, unknown>;
	}[];
}

interface ExportGroup {
	label: string | null;
	justify: Justify;
	align: Align;
	gap: Gap;
	wrap: boolean;
	grow: boolean;
	columns: ExportColumn[];
}

/** One layout inside an export document. */
export interface ExportLayout {
	name: string;
	groups: ExportGroup[];
}

/**
 * A portable export: one layout or all of them. v3 documents — a single layout
 * spread across the root as `{ layout, groups }` — are still read on import, so
 * files exported before this stays usable.
 */
export interface ExportDoc {
	version: 4;
	layouts: ExportLayout[];
}

function groupsToExport(layoutId: string): ExportGroup[] {
	return getGroupViews(layoutId).map((g) => ({
		label: g.label,
		justify: g.justify,
		align: g.align,
		gap: g.gap,
		wrap: g.wrap,
		grow: g.grow,
		columns: g.columns.map((col) => ({
			align: col.align,
			gap: col.gap,
			width: col.width,
			grow: col.grow,
			cards: col.cards.map((c) => ({
				key: c.key,
				component: c.component,
				enabled: c.enabled,
				config: c.config
			}))
		}))
	}));
}

/** Export one layout by id, or every layout when no id is given. */
export function exportConfig(layoutId?: string): ExportDoc {
	const all = listLayouts();
	const picked = layoutId ? all.filter((l) => l.id === layoutId) : all;
	return {
		version: 4,
		layouts: picked.map((l) => ({ name: l.name, groups: groupsToExport(l.id) }))
	};
}

type ColumnSpec = Partial<NewColumn> & { cards: Partial<NewCard>[] };
type GroupSpec = Partial<NewGroup> & { columns: ColumnSpec[] };

/** Accept both shapes: v4's `layouts` array and v3's single root layout. */
function readExportDoc(doc: Record<string, unknown>): ExportLayout[] {
	if (Array.isArray(doc.layouts)) {
		return (doc.layouts as ExportLayout[]).map((l, i) => ({
			name: typeof l?.name === 'string' && l.name.trim() ? l.name : `Layout ${i + 1}`,
			groups: Array.isArray(l?.groups) ? l.groups : []
		}));
	}
	if (Array.isArray(doc.groups)) {
		const name = typeof doc.layout === 'string' && doc.layout.trim() ? doc.layout : 'Imported';
		return [{ name, groups: doc.groups as ExportGroup[] }];
	}
	throw new Error('Expected a HAMM export — a { "layouts": [...] } document.');
}

function toGroupSpecs(gs: ExportGroup[]): GroupSpec[] {
	return gs.map((g) => ({
		label: g.label,
		justify: g.justify,
		align: g.align,
		gap: g.gap,
		wrap: g.wrap,
		grow: g.grow,
		columns: (g.columns ?? []).map((col) => ({
			align: col.align,
			gap: col.gap,
			width: col.width,
			grow: col.grow,
			cards: (col.cards ?? []).map((c) => ({
				key: c.key ?? null,
				component: String(c.component ?? 'Entities'),
				enabled: c.enabled,
				config: c.config
			}))
		}))
	}));
}

/**
 * Import creates layouts rather than overwriting one, so bringing a file in
 * can't cost you work you already have. A name already in use gains a suffix.
 */
function availableName(base: string, taken: Set<string>): string {
	if (!taken.has(base)) return base;
	for (let n = 2; ; n++) {
		const candidate = `${base} (${n})`;
		if (!taken.has(candidate)) return candidate;
	}
}

/** The handle drizzle hands a `db.transaction` callback. */
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Fill a freshly created layout. Row → column → card, inside the caller's tx. */
function insertGroups(tx: Tx, layoutId: string, specs: GroupSpec[]): number {
	let cardCount = 0;
	specs.forEach((spec, gi) => {
		const group = tx
			.insert(groups)
			.values({
				layoutId,
				position: gi,
				label: spec.label ?? null,
				justify: spec.justify ?? 'start',
				align: spec.align ?? 'center',
				gap: spec.gap ?? 'lg',
				wrap: spec.wrap ?? false,
				grow: spec.grow ?? false
			})
			.returning()
			.get();
		spec.columns.forEach((colSpec, ci) => {
			const column = tx
				.insert(columns)
				.values({
					groupId: group.id,
					position: ci,
					align: colSpec.align ?? 'stretch',
					gap: colSpec.gap ?? 'md',
					width: colSpec.width ?? 0,
					grow: colSpec.grow ?? false
				})
				.returning()
				.get();
			colSpec.cards.forEach((c, ci2) => {
				tx.insert(cards)
					.values({
						columnId: column.id,
						key: c.key ?? null,
						component: c.component ?? 'Entities',
						position: ci2,
						enabled: c.enabled ?? true,
						config: c.config ?? {}
					})
					.run();
				cardCount++;
			});
		});
	});
	return cardCount;
}

/**
 * Import a HAMM export as new layouts, leaving existing ones untouched.
 * Returns what was created so the panel can name it and switch to it.
 */
export function importLayout(doc: Record<string, unknown>): {
	layouts: LayoutView[];
	cards: number;
} {
	const incoming = readExportDoc(doc);
	const taken = new Set(listLayouts().map((l) => l.name));
	let maxPos = listLayouts().reduce((m, l) => Math.max(m, l.position), -1);
	const created: LayoutView[] = [];
	let cardCount = 0;

	db.transaction((tx) => {
		for (const item of incoming) {
			const name = availableName(item.name, taken);
			taken.add(name);
			const layout = tx.insert(layouts).values({ name, position: ++maxPos }).returning().get();
			cardCount += insertGroups(tx, layout.id, toGroupSpecs(item.groups));
			created.push({ id: layout.id, name: layout.name, position: layout.position });
		}
	});

	emitConfigChanged('cards');
	return { layouts: created, cards: cardCount };
}
