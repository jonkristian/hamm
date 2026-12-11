// HTML5 drag-and-drop gesture tracker for the layout editor, adapted from the
// SailorCMS `Blocks` pattern: the Layout draft owns the tree, this only tracks
// what's being dragged and resolves a drop into before | after | inside from the
// pointer's vertical position over the target (top quarter → before, bottom
// quarter → after, middle → inside/nest), then hands it to `draft.drop`.
//
// HTML5 DnD (not pointer/touch) is deliberate — layout building is a desktop
// task here, and it gives us the browser's native drag preview for free.

import { createContext } from 'svelte';
import type { LayoutDraft, NodeKind, DropPos } from '$lib/layoutDraft/index.svelte';

export type DndKind = NodeKind;

export function createLayoutDnd(draft: LayoutDraft) {
	let draggedId = $state<string | null>(null);
	let draggedKind = $state<DndKind | null>(null);
	let overId = $state<string | null>(null);
	let overKind = $state<DndKind | null>(null);
	let dropPos = $state<DropPos>('after');
	function reset() {
		draggedId = null;
		draggedKind = null;
		overId = null;
		overKind = null;
	}

	/** Commit the drag onto a target, then clear. */
	function drop(targetId: string, targetKind: DndKind) {
		const dragged = draggedId && draggedKind ? { id: draggedId, kind: draggedKind } : null;
		const pos = dropPos;
		reset();
		if (dragged) draft.drop(dragged, { id: targetId, kind: targetKind }, pos);
	}

	return {
		get draggedId() {
			return draggedId;
		},
		get draggedKind() {
			return draggedKind;
		},
		get overId() {
			return overId;
		},
		get dropPos() {
			return dropPos;
		},

		start(event: DragEvent, id: string, kind: DndKind) {
			draggedId = id;
			draggedKind = kind;
			if (event.dataTransfer) {
				event.dataTransfer.effectAllowed = 'move';
				event.dataTransfer.setData('text/plain', id);
				// Drag the whole block, not the little grip that started it.
				const handle = event.currentTarget as HTMLElement;
				const block = handle.closest('.block, .card-editor') as HTMLElement | null;
				if (block) event.dataTransfer.setDragImage(block, 16, 16);
			}
		},

		/**
		 * Track hover. `'nest'` mode splits the target into three zones — top quarter
		 * before, bottom quarter after (both place standalone), middle joins/nests
		 * (SailorCMS's original scheme). `'flat'` mode is a plain before/after target
		 * split at the midline (plain reordering, no nesting).
		 */
		over(event: DragEvent, id: string, mode: 'nest' | 'flat', kind: DndKind) {
			event.preventDefault();
			event.stopPropagation();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
			if (draggedId == null) return;

			overId = id;
			overKind = kind;
			const el = event.currentTarget as HTMLElement;
			const rect = el.getBoundingClientRect();
			const y = event.clientY - rect.top;
			const h = rect.height;
			if (mode === 'nest') {
				if (y < h * 0.28) dropPos = 'before';
				else if (y > h * 0.72) dropPos = 'after';
				else dropPos = 'inside';
			} else {
				dropPos = y < h / 2 ? 'before' : 'after';
			}
		},

		leave(event: DragEvent) {
			// Don't clear between adjacent targets — `over` re-sets the active target
			// every move, and clearing here just flickers the indicator. Only clear
			// when the pointer leaves every target (relatedTarget is null).
			if (event.relatedTarget == null && overId != null) overId = null;
		},

		/**
		 * Fired on the source's `dragend` — always fires, even when the pointer is
		 * released in the empty gap between two flex items where no element handles
		 * the native `drop` (a dead zone, worst on rows with the largest gap). If a
		 * native drop already ran it cleared `overId`, so this no-ops; otherwise it
		 * commits the drop against the last hovered target.
		 */
		end() {
			if (draggedId != null && overId != null && overId !== draggedId) {
				drop(overId, overKind ?? 'card');
			} else reset();
		},

		drop
	};
}

export type LayoutDnd = ReturnType<typeof createLayoutDnd>;

export const [getLayoutDnd, setLayoutDnd] = createContext<LayoutDnd>();
