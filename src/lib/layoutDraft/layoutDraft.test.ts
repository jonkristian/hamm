import { describe, it, expect, beforeEach } from 'vitest';
import { createLayoutDraft, type LayoutDraftDeps } from './index.svelte';
import type { CardView, ColumnView, GroupView } from '$lib/types';
import type { SaveRow } from '$lib/server/config';

// ── Fixtures ──

function card(id: string, config: Record<string, unknown> = {}): CardView {
	return {
		id,
		key: null,
		columnId: null,
		component: 'Entities',
		position: 0,
		enabled: true,
		config
	};
}
function column(id: string, cards: CardView[], extra: Partial<ColumnView> = {}): ColumnView {
	for (const c of cards) c.columnId = id;
	return { id, position: 0, align: 'stretch', gap: 'md', width: 0, grow: false, cards, ...extra };
}
function row(id: string, columns: ColumnView[]): GroupView {
	return {
		id,
		position: 0,
		label: null,
		justify: 'start',
		align: 'center',
		gap: 'lg',
		wrap: false,
		grow: false,
		columns
	};
}

/** Two rows: r1 holds c1 [a, b] and c2 [x]; r2 holds c3 [y]. */
function sample(): GroupView[] {
	return [
		row('r1', [column('c1', [card('a'), card('b')]), column('c2', [card('x')], { width: 40 })]),
		row('r2', [column('c3', [card('y')])])
	];
}

/** An in-memory store standing in for the database: save gives new nodes real ids. */
function fakeStore(layouts: Record<string, GroupView[]>) {
	let n = 0;
	const saved: { layoutId: string; rows: SaveRow[] }[] = [];
	let failNext = false;
	const deps: LayoutDraftDeps = {
		async load(id) {
			return JSON.parse(JSON.stringify(layouts[id] ?? []));
		},
		async save(layoutId, rows) {
			if (failNext) {
				failNext = false;
				throw new Error('disk full');
			}
			saved.push({ layoutId, rows: JSON.parse(JSON.stringify(rows)) });
			layouts[layoutId] = rows.map((r) => {
				const rid = r.groupId ?? `db-${++n}`;
				return row(
					rid,
					r.columns.map((c) => {
						const cid = c.id ?? `db-${++n}`;
						return column(
							cid,
							c.cards.map((k) => ({
								...card(k.id ?? `db-${++n}`, k.config),
								component: k.component
							})),
							{ align: c.align, gap: c.gap, width: c.width, grow: c.grow }
						);
					})
				);
			});
		}
	};
	return { deps, layouts, saved, failNextSave: () => (failNext = true) };
}

const ids = (rows: GroupView[]) =>
	rows.map(
		(r) =>
			`${r.id}:` + r.columns.map((c) => `${c.id}[${c.cards.map((k) => k.id).join(',')}]`).join(' ')
	);

let store: ReturnType<typeof fakeStore>;
let draft: ReturnType<typeof createLayoutDraft>;

beforeEach(async () => {
	store = fakeStore({ L1: sample(), L2: [row('q1', [])] });
	draft = createLayoutDraft(store.deps);
	await draft.open('L1');
});

// ── Dirty, discard ──

describe('dirty and discard', () => {
	it('opens clean', () => {
		expect(draft.layoutId).toBe('L1');
		expect(draft.dirty).toBe(false);
	});

	it('sees a field edit written straight onto a node, and discard reverts it', () => {
		draft.rows[0].gap = 'sm';
		draft.rows[0].columns[0].cards[0].config.entity_id = 'light.hall';
		expect(draft.dirty).toBe(true);

		draft.discard();
		expect(draft.dirty).toBe(false);
		expect(draft.rows[0].gap).toBe('lg');
		expect(draft.rows[0].columns[0].cards[0].config.entity_id).toBeUndefined();
	});

	it('keeps the same rows array across discard, so a held reference stays live', () => {
		const held = draft.rows;
		draft.remove('r2');
		draft.discard();
		expect(held).toBe(draft.rows);
		expect(held).toHaveLength(2);
	});

	it('gives every card a config object even when the server sent none', async () => {
		const bare = sample();
		(bare[0].columns[0].cards[0] as Partial<CardView>).config = undefined;
		const d = createLayoutDraft(fakeStore({ L: bare }).deps);
		await d.open('L');
		expect(d.rows[0].columns[0].cards[0].config).toEqual({});
	});
});

// ── Shape changes ──

describe('adding and removing', () => {
	it('adds an empty column to a row, and cards into it', () => {
		const rowId = draft.addRow();
		const colId = draft.addColumn(rowId)!;
		const newRow = draft.rows.at(-1)!;
		expect(newRow.columns.map((c) => c.id)).toEqual([colId]);
		expect(newRow.columns[0].cards).toEqual([]);

		const first = draft.addCard(colId)!;
		const second = draft.addCard(colId)!;
		expect(newRow.columns[0].cards.map((c) => c.id)).toEqual([first, second]);
		expect(newRow.columns[0].cards[0].columnId).toBe(colId);
	});

	it('adds a card to a row as a column of its own', () => {
		const cardId = draft.addCard('r2')!;
		const r2 = draft.rows[1];
		expect(r2.columns).toHaveLength(2);
		expect(r2.columns[1].cards.map((c) => c.id)).toEqual([cardId]);
		expect(r2.columns[1].cards[0].columnId).toBe(r2.columns[1].id);
	});

	it('adds nothing to an id it does not know', () => {
		expect(draft.addCard('nope')).toBeNull();
		expect(draft.addColumn('nope')).toBeNull();
		expect(draft.dirty).toBe(false);
	});

	it('removes a row, a column, or a card by id', () => {
		draft.remove('b');
		draft.remove('c2');
		draft.remove('r2');
		expect(ids(draft.rows)).toEqual(['r1:c1[a]']);
	});

	it('takes a column with it when its last card is removed', () => {
		draft.remove('x');
		expect(ids(draft.rows)).toEqual(['r1:c1[a,b]', 'r2:c3[y]']);
	});
});

// ── Drag and drop ──

describe('drop', () => {
	it('reorders rows', () => {
		draft.drop({ id: 'r2', kind: 'row' }, { id: 'r1', kind: 'row' }, 'before');
		expect(draft.rows.map((r) => r.id)).toEqual(['r2', 'r1']);
	});

	it('moves a column into another row', () => {
		draft.drop({ id: 'c3', kind: 'column' }, { id: 'c1', kind: 'column' }, 'after');
		expect(ids(draft.rows)).toEqual(['r1:c1[a,b] c3[y] c2[x]', 'r2:']);
	});

	it('moves a card beside another card, into that card’s column', () => {
		draft.drop({ id: 'y', kind: 'card' }, { id: 'a', kind: 'card' }, 'after');
		expect(ids(draft.rows)).toEqual(['r1:c1[a,y,b] c2[x]', 'r2:']);
		expect(draft.rows[0].columns[0].cards[1].columnId).toBe('c1');
	});

	it('joins a column when a card lands in its middle', () => {
		draft.drop({ id: 'a', kind: 'card' }, { id: 'c2', kind: 'column' }, 'inside');
		expect(ids(draft.rows)).toEqual(['r1:c1[b] c2[x,a]', 'r2:c3[y]']);
	});

	it('does nothing when a lone card is dropped into its own column', () => {
		draft.drop({ id: 'x', kind: 'card' }, { id: 'c2', kind: 'column' }, 'inside');
		expect(ids(draft.rows)).toEqual(ids(sample()));
	});

	it('pulls a card out into a new column when it lands on a column’s edge', () => {
		draft.drop({ id: 'a', kind: 'card' }, { id: 'c2', kind: 'column' }, 'after');
		const r1 = draft.rows[0];
		expect(r1.columns.map((c) => c.cards.map((k) => k.id))).toEqual([['b'], ['x'], ['a']]);
		const fresh = r1.columns[2];
		expect(fresh.id).toMatch(/^new-/);
		expect(fresh.cards[0].columnId).toBe(fresh.id);
	});

	it('moves a lone card with its column, so its sizing comes along', () => {
		draft.drop({ id: 'x', kind: 'card' }, { id: 'r2', kind: 'row' }, 'after');
		expect(ids(draft.rows)).toEqual(['r1:c1[a,b]', 'r2:c3[y] c2[x]']);
		expect(draft.rows[1].columns[1].width).toBe(40);
	});

	it('appends a card dropped on a row as a standalone column', () => {
		draft.drop({ id: 'a', kind: 'card' }, { id: 'r2', kind: 'row' }, 'after');
		expect(draft.rows[1].columns.map((c) => c.cards.map((k) => k.id))).toEqual([['y'], ['a']]);
	});

	it('ignores combinations that mean nothing', () => {
		draft.drop({ id: 'r1', kind: 'row' }, { id: 'a', kind: 'card' }, 'before');
		draft.drop({ id: 'c1', kind: 'column' }, { id: 'r2', kind: 'row' }, 'after');
		draft.drop({ id: 'a', kind: 'card' }, { id: 'a', kind: 'card' }, 'after');
		expect(ids(draft.rows)).toEqual(ids(sample()));
		expect(draft.dirty).toBe(false);
	});
});

// ── Card entity ──

describe('setCardEntity', () => {
	it('switches the card type when the entity’s domain has an obvious one', () => {
		draft.setCardEntity('a', 'weather.home');
		const a = draft.rows[0].columns[0].cards[0];
		expect(a.config.entity_id).toBe('weather.home');
		expect(a.component).toBe('Weather');
	});

	it('leaves the type alone for other domains', () => {
		draft.rows[0].columns[0].cards[0].component = 'Calendar';
		draft.setCardEntity('a', 'sensor.temp');
		expect(draft.rows[0].columns[0].cards[0].component).toBe('Calendar');
	});

	it('clears the entity', () => {
		draft.setCardEntity('a', 'light.hall');
		draft.setCardEntity('a', undefined);
		expect('entity_id' in draft.rows[0].columns[0].cards[0].config).toBe(false);
	});
});

// ── Save and open ──

describe('save', () => {
	it('sends new nodes without ids, then reloads them with real ones', async () => {
		const rowId = draft.addRow();
		draft.addCard(rowId);
		expect(await draft.save()).toBe(true);

		const sent = store.saved[0].rows;
		expect(sent[0].groupId).toBe('r1');
		expect(sent[2].groupId).toBeUndefined();
		expect(sent[2].columns[0].id).toBeUndefined();
		expect(sent[2].columns[0].cards[0].id).toBeUndefined();

		expect(JSON.stringify(draft.rows)).not.toContain('new-');
		expect(draft.dirty).toBe(false);
	});

	it('keeps the edits and reports the error when the save fails', async () => {
		draft.remove('r2');
		store.failNextSave();
		expect(await draft.save()).toBe(false);
		expect(draft.error).toBeInstanceOf(Error);
		expect(draft.dirty).toBe(true);
		expect(draft.rows).toHaveLength(1);

		expect(await draft.save()).toBe(true);
		expect(draft.error).toBeNull();
	});
});

describe('open', () => {
	it('switches freely when there is nothing unsaved', async () => {
		expect(await draft.open('L2')).toBe(true);
		expect(draft.layoutId).toBe('L2');
		expect(draft.rows.map((r) => r.id)).toEqual(['q1']);
	});

	it('refuses to switch away from unsaved edits without being told what to do', async () => {
		draft.remove('r2');
		expect(await draft.open('L2')).toBe(false);
		expect(draft.layoutId).toBe('L1');
		expect(draft.dirty).toBe(true);
		expect(store.saved).toHaveLength(0);
	});

	it('saves unsaved edits first when asked to', async () => {
		draft.remove('r2');
		expect(await draft.open('L2', { unsaved: 'save' })).toBe(true);
		expect(store.layouts.L1).toHaveLength(1);
		expect(draft.layoutId).toBe('L2');
	});

	it('stays put when that save fails', async () => {
		draft.remove('r2');
		store.failNextSave();
		expect(await draft.open('L2', { unsaved: 'save' })).toBe(false);
		expect(draft.layoutId).toBe('L1');
		expect(draft.dirty).toBe(true);
	});

	it('drops unsaved edits when told to discard', async () => {
		draft.remove('r2');
		expect(await draft.open('L2', { unsaved: 'discard' })).toBe(true);
		expect(store.saved).toHaveLength(0);
		expect(store.layouts.L1).toHaveLength(2);
	});

	it('opens nothing when given no layout', async () => {
		await draft.open(null);
		expect(draft.layoutId).toBeNull();
		expect(draft.rows).toEqual([]);
		expect(await draft.save()).toBe(true);
		expect(store.saved).toHaveLength(0);
	});
});
