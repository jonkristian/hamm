// Internal to the Layout draft: pure operations on its row tree. Each mutates the
// passed array in place. Nothing outside src/lib/layoutDraft should import this;
// the draft's interface (index.svelte.ts) is what callers and tests use.
//
// The one subtlety: a card that is the SOLE card of its column IS a standalone
// column already, so moving it at the row level reuses that column (keeping its
// id and sizing) instead of minting a fresh one.

import type { CardView, ColumnView, GroupView } from '$lib/types';

export type NodeKind = 'row' | 'column' | 'card';
export type DropPos = 'before' | 'after' | 'inside';

/** Nodes made in the draft carry this prefix until a save gives them real ids. */
export const NEW_PREFIX = 'new-';
export const isNew = (id: string) => id.startsWith(NEW_PREFIX);

let seq = 0;
function newId(): string {
	return `${NEW_PREFIX}${++seq}-${Math.floor(Math.random() * 1e6)}`;
}

export function blankRow(position: number): GroupView {
	return {
		id: newId(),
		position,
		label: null,
		justify: 'start',
		align: 'center',
		gap: 'lg',
		wrap: false,
		grow: false,
		columns: []
	};
}

function blankColumn(cards: CardView[]): ColumnView {
	const id = newId();
	for (const c of cards) c.columnId = id;
	return { id, position: 0, align: 'stretch', gap: 'md', width: 0, grow: false, cards };
}

export function blankCard(): CardView {
	return {
		id: newId(),
		key: null,
		columnId: null,
		component: 'Entities',
		position: 0,
		enabled: true,
		config: {}
	};
}

function locateColumn(rows: GroupView[], colId: string): { gi: number; ci: number } | null {
	for (let gi = 0; gi < rows.length; gi++) {
		const ci = rows[gi].columns.findIndex((c) => c.id === colId);
		if (ci >= 0) return { gi, ci };
	}
	return null;
}

function locateCard(
	rows: GroupView[],
	cardId: string
): { gi: number; ci: number; cardIdx: number } | null {
	for (let gi = 0; gi < rows.length; gi++) {
		for (let ci = 0; ci < rows[gi].columns.length; ci++) {
			const cardIdx = rows[gi].columns[ci].cards.findIndex((c) => c.id === cardId);
			if (cardIdx >= 0) return { gi, ci, cardIdx };
		}
	}
	return null;
}

export function findCard(rows: GroupView[], cardId: string): CardView | null {
	const at = locateCard(rows, cardId);
	return at ? rows[at.gi].columns[at.ci].cards[at.cardIdx] : null;
}

export function findColumn(rows: GroupView[], colId: string): ColumnView | null {
	const at = locateColumn(rows, colId);
	return at ? rows[at.gi].columns[at.ci] : null;
}

/** Take a card out of its column; an emptied column goes with it. */
function takeCard(rows: GroupView[], cardId: string): CardView | null {
	const at = locateCard(rows, cardId);
	if (!at) return null;
	const col = rows[at.gi].columns[at.ci];
	const [card] = col.cards.splice(at.cardIdx, 1);
	if (col.cards.length === 0) rows[at.gi].columns.splice(at.ci, 1);
	return card;
}

export function moveRow(rows: GroupView[], draggedId: string, targetId: string, pos: DropPos) {
	if (draggedId === targetId) return;
	const from = rows.findIndex((g) => g.id === draggedId);
	if (from < 0) return;
	const [row] = rows.splice(from, 1);
	let to = rows.findIndex((g) => g.id === targetId);
	if (to < 0) {
		rows.splice(from, 0, row);
		return;
	}
	if (pos === 'after') to += 1;
	rows.splice(to, 0, row);
}

/** Move a whole column before/after another column, possibly across rows. */
export function moveColumn(rows: GroupView[], draggedId: string, targetId: string, pos: DropPos) {
	if (draggedId === targetId) return;
	const src = locateColumn(rows, draggedId);
	if (!src) return;
	const [col] = rows[src.gi].columns.splice(src.ci, 1);
	const tgt = locateColumn(rows, targetId);
	if (!tgt) {
		rows[src.gi].columns.splice(src.ci, 0, col);
		return;
	}
	rows[tgt.gi].columns.splice(pos === 'after' ? tgt.ci + 1 : tgt.ci, 0, col);
}

/** Append a card to an existing column. */
export function moveCardIntoColumn(rows: GroupView[], cardId: string, targetColId: string) {
	const target = findColumn(rows, targetColId);
	// Already this column's card: no-op. Guards a lone card dropped on its own
	// column, whose take would otherwise prune the target before re-inserting.
	if (!target || target.cards.some((c) => c.id === cardId)) return;
	const card = takeCard(rows, cardId);
	if (!card) return;
	card.columnId = target.id;
	target.cards.push(card);
}

/** Move a card before/after another card, into that card's column. */
export function moveCardBesideCard(
	rows: GroupView[],
	cardId: string,
	targetCardId: string,
	pos: DropPos
) {
	if (cardId === targetCardId || !locateCard(rows, targetCardId)) return;
	const card = takeCard(rows, cardId);
	if (!card) return;
	const tgt = locateCard(rows, targetCardId)!; // re-locate: the take may have shifted it
	const col = rows[tgt.gi].columns[tgt.ci];
	card.columnId = col.id;
	col.cards.splice(pos === 'after' ? tgt.cardIdx + 1 : tgt.cardIdx, 0, card);
}

/**
 * Make a card a standalone column in `targetRowId`, before/after `targetColId`
 * (or appended when that is null). A card already alone in its column moves
 * with that column, so its sizing comes along.
 */
export function moveCardToRow(
	rows: GroupView[],
	cardId: string,
	targetRowId: string,
	targetColId: string | null,
	pos: DropPos
) {
	const at = locateCard(rows, cardId);
	const gi = rows.findIndex((g) => g.id === targetRowId);
	if (!at || gi < 0) return;
	const sourceCol = rows[at.gi].columns[at.ci];

	let col: ColumnView;
	if (sourceCol.cards.length === 1) {
		if (targetColId) return moveColumn(rows, sourceCol.id, targetColId, pos);
		[col] = rows[at.gi].columns.splice(at.ci, 1);
	} else {
		col = blankColumn([takeCard(rows, cardId)!]);
	}

	const idx = targetColId ? rows[gi].columns.findIndex((c) => c.id === targetColId) : -1;
	if (idx < 0) rows[gi].columns.push(col);
	else rows[gi].columns.splice(pos === 'after' ? idx + 1 : idx, 0, col);
}

/** Append an empty column to a row. */
export function addColumn(rows: GroupView[], rowId: string): string | null {
	const row = rows.find((x) => x.id === rowId);
	if (!row) return null;
	const col = blankColumn([]);
	row.columns.push(col);
	return col.id;
}

/**
 * Append a blank card to a column, or to a row, where it stands on its own
 * (in a column of one).
 */
export function addCard(rows: GroupView[], parentId: string): string | null {
	const card = blankCard();
	const row = rows.find((x) => x.id === parentId);
	if (row) {
		row.columns.push(blankColumn([card]));
		return card.id;
	}
	const col = findColumn(rows, parentId);
	if (!col) return null;
	card.columnId = col.id;
	col.cards.push(card);
	return card.id;
}

/** Remove a row, column or card by id. A column emptied by losing its last card goes too. */
export function remove(rows: GroupView[], id: string) {
	const ri = rows.findIndex((r) => r.id === id);
	if (ri >= 0) {
		rows.splice(ri, 1);
		return;
	}
	const col = locateColumn(rows, id);
	if (col) {
		rows[col.gi].columns.splice(col.ci, 1);
		return;
	}
	takeCard(rows, id);
}
