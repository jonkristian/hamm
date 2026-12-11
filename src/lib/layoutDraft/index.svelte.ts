// The Layout draft: the admin panel's unsaved working copy of one layout.
//
// Editors write field edits (gap, align, label, card config…) straight onto the
// nodes in `rows`; anything that changes the tree's shape goes through a method
// here. Nothing reaches the mirror until `save()`.
//
// Loading and saving are passed in, so the page hands it the remote functions
// and tests hand it an in-memory fake.

import { createContext } from 'svelte';
import type { ComponentName, GroupView } from '$lib/types';
import type { SaveRow } from '$lib/server/config';
import * as tree from './tree';

export type { NodeKind, DropPos } from './tree';

export interface LayoutDraftDeps {
	load(layoutId: string): Promise<GroupView[]>;
	save(layoutId: string, rows: SaveRow[]): Promise<void>;
}

/** Entity domains that map unambiguously to a card type. */
const DOMAIN_CARD_TYPE: Record<string, ComponentName> = {
	weather: 'Weather',
	calendar: 'Calendar',
	person: 'Person',
	device_tracker: 'Person',
	plant: 'Plants',
	camera: 'Camera'
};

function clone<T>(v: T): T {
	return JSON.parse(JSON.stringify(v));
}

function toSaveTree(rows: GroupView[]): SaveRow[] {
	const realId = (id: string) => (tree.isNew(id) ? undefined : id);
	return rows.map((r) => ({
		groupId: realId(r.id),
		label: r.label,
		justify: r.justify,
		align: r.align,
		gap: r.gap,
		wrap: r.wrap,
		grow: r.grow,
		columns: r.columns.map((col) => ({
			id: realId(col.id),
			align: col.align,
			gap: col.gap,
			width: col.width,
			grow: col.grow,
			cards: col.cards.map((c) => ({
				id: realId(c.id),
				key: c.key,
				component: c.component,
				enabled: c.enabled,
				config: c.config
			}))
		}))
	}));
}

export function createLayoutDraft(
	deps: LayoutDraftDeps,
	initial?: { layoutId: string | null; rows: GroupView[] }
) {
	// Never reassigned, only spliced, so `draft.rows` read once stays live.
	const rows = $state<GroupView[]>([]);
	let layoutId = $state<string | null>(null);
	let snapshot = $state('[]');
	let saving = $state(false);
	let error = $state<unknown>(null);

	function seed(next: GroupView[]) {
		const copy = clone(next);
		for (const r of copy) for (const c of r.columns) for (const k of c.cards) k.config ??= {};
		rows.splice(0, rows.length, ...copy);
		snapshot = JSON.stringify(rows);
	}

	const isDirty = () => JSON.stringify(rows) !== snapshot;

	async function save(): Promise<boolean> {
		if (!layoutId) return true;
		if (saving) return false;
		saving = true;
		error = null;
		try {
			await deps.save(layoutId, toSaveTree(rows));
			// Re-seed from the server so new nodes get their real ids.
			seed(await deps.load(layoutId));
			return true;
		} catch (e) {
			error = e;
			console.error('Saving the layout failed', e);
			return false;
		} finally {
			saving = false;
		}
	}

	if (initial) {
		layoutId = initial.layoutId;
		seed(initial.rows);
	}

	return {
		/** The working tree. Write field edits onto its nodes directly. */
		get rows(): GroupView[] {
			return rows;
		},
		get layoutId() {
			return layoutId;
		},
		get dirty() {
			return isDirty();
		},
		get saving() {
			return saving;
		},
		/** What the last save threw, or null. Cleared when a save starts. */
		get error() {
			return error;
		},

		/**
		 * Switch to another layout (or to none). With unsaved edits, say what to do
		 * with them: `save` them first (if that save fails, this returns false and
		 * the draft stays as it is), or `discard` them. Without a choice it refuses
		 * and returns false, so edits are never saved or lost silently.
		 */
		async open(id: string | null, opts: { unsaved?: 'save' | 'discard' } = {}): Promise<boolean> {
			if (isDirty()) {
				if (!opts.unsaved) return false;
				if (opts.unsaved === 'save' && !(await save())) return false;
			}
			const next = id ? await deps.load(id) : [];
			layoutId = id;
			error = null;
			seed(next);
			return true;
		},

		/** Publish the draft, then reload it so new nodes have real ids. False on failure. */
		save,

		/** Throw away unsaved edits. */
		discard() {
			if (isDirty()) seed(JSON.parse(snapshot));
		},

		addRow(): string {
			const row = tree.blankRow(rows.length);
			rows.push(row);
			return row.id;
		},
		/** Add an empty column to the end of a row. Returns its id. */
		addColumn(rowId: string): string | null {
			return tree.addColumn(rows, rowId);
		},
		/**
		 * Add a blank card to the end of a column, or of a row, where it stands on
		 * its own. Returns its id.
		 */
		addCard(parentId: string): string | null {
			return tree.addCard(rows, parentId);
		},
		/** Remove a row, column or card. A column left with no cards goes too. */
		remove(id: string) {
			tree.remove(rows, id);
		},

		/**
		 * Apply a drag-and-drop. `pos` is where on the target it landed: its top
		 * or bottom edge, or (for a column) its middle. Combinations that mean
		 * nothing, like a row onto a card, are ignored.
		 */
		drop(
			dragged: { id: string; kind: tree.NodeKind },
			target: { id: string; kind: tree.NodeKind },
			pos: tree.DropPos
		) {
			if (dragged.id === target.id) return;
			if (dragged.kind === 'row' && target.kind === 'row') {
				tree.moveRow(rows, dragged.id, target.id, pos);
			} else if (dragged.kind === 'column' && target.kind === 'column') {
				tree.moveColumn(rows, dragged.id, target.id, pos);
			} else if (dragged.kind === 'card') {
				if (target.kind === 'card') {
					tree.moveCardBesideCard(rows, dragged.id, target.id, pos);
				} else if (target.kind === 'column') {
					if (pos === 'inside') {
						// Middle of a column: join it.
						tree.moveCardIntoColumn(rows, dragged.id, target.id);
					} else {
						// Edge of a column: a standalone card beside it.
						const row = rows.find((r) => r.columns.some((c) => c.id === target.id));
						if (row) tree.moveCardToRow(rows, dragged.id, row.id, target.id, pos);
					}
				} else {
					tree.moveCardToRow(rows, dragged.id, target.id, null, pos);
				}
			}
		},

		/**
		 * Point a card at an entity. When the entity's domain has an obvious card
		 * type (a weather entity → Weather), the card switches to it.
		 */
		setCardEntity(cardId: string, entityId: string | undefined) {
			const card = tree.findCard(rows, cardId);
			if (!card) return;
			if (!entityId) {
				delete card.config.entity_id;
				return;
			}
			card.config.entity_id = entityId;
			const inferred = DOMAIN_CARD_TYPE[entityId.split('.')[0]];
			if (inferred) card.component = inferred;
		}
	};
}

export type LayoutDraft = ReturnType<typeof createLayoutDraft>;

export const [getLayoutDraft, setLayoutDraft] = createContext<LayoutDraft>();
