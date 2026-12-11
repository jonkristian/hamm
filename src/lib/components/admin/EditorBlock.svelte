<script lang="ts">
	import Icon from '@iconify/svelte';
	import type { Snippet } from 'svelte';
	import { getLayoutDnd, type DndKind } from './layoutDnd.svelte';
	import { t } from '$lib/i18n/index.svelte';

	// One visual treatment for every nesting level (row, column). Structure is
	// identical so parents and children read as the same kind of thing, set apart
	// by space and indent rather than a different design. The header stays minimal
	// — grip · caret+title · badge · cog · delete — with placement controls tucked
	// behind the cog, and nested children behind the caret.
	let {
		title = '',
		summary = '',
		badge,
		level = 'row',
		collapsible = true,
		defaultOpen = false,
		canDrag = true,
		onDelete,
		controls,
		children,
		dndId,
		dndKind,
		list
	}: {
		title?: string;
		summary?: string;
		badge?: string | number;
		level?: 'row' | 'column';
		/** When false the block is always expanded and shows no chevron. */
		collapsible?: boolean;
		defaultOpen?: boolean;
		/** When false this block has no drag grip (e.g. a one-card column — you
		 *  drag its card instead, which can nest). It stays a drop target. */
		canDrag?: boolean;
		onDelete: () => void;
		controls?: Snippet;
		children?: Snippet;
		// Drag-and-drop across the layout tree: the grip is the source, the block is
		// a drop target, and the drop goes to the Layout draft. Omitted by lists
		// that reorder within themselves — an entity list is a flat array in one
		// card's config, with none of the tree's nesting or cross-container rules —
		// which pass the plain handlers below instead.
		dndId?: string;
		dndKind?: DndKind;
		list?: {
			onGrab: (event: DragEvent) => void;
			onOver: (event: DragEvent) => void;
			onLeave: () => void;
			onDrop: () => void;
			onEnd: () => void;
			/** Which edge to draw the drop line on, or null for none. */
			edge: 'before' | 'after' | null;
		};
	} = $props();

	// svelte-ignore state_referenced_locally
	const dnd = dndId ? getLayoutDnd() : undefined;

	// svelte-ignore state_referenced_locally
	let userOpen = $state(defaultOpen);
	const open = $derived(collapsible ? userOpen : true);
	let optionsOpen = $state(false);

	// A card over a column uses nest zones (edges place standalone, middle joins);
	// column-over-column and row-over-row are flat before/after reorders.
	const mode = $derived(dnd?.draggedKind === 'card' && dndKind === 'column' ? 'nest' : 'flat');
	const over = $derived(
		list ? list.edge : dnd && dnd.overId === dndId && dnd.draggedId !== dndId ? dnd.dropPos : null
	);
</script>

<div
	class="block block--{level}"
	class:open
	class:drop-before={over === 'before'}
	class:drop-after={over === 'after'}
	class:drop-inside={over === 'inside'}
	role="group"
	ondragover={(e) => (list ? list.onOver(e) : dnd?.over(e, dndId!, mode, dndKind!))}
	ondragleave={(e) => (list ? list.onLeave() : dnd?.leave(e))}
	ondrop={(e) => {
		e.preventDefault();
		e.stopPropagation();
		if (list) list.onDrop();
		else dnd?.drop(dndId!, dndKind!);
	}}
>
	<div class="head">
		{#if canDrag}
			<span
				class="grip"
				title={t('Drag to move')}
				draggable="true"
				role="button"
				tabindex="-1"
				ondragstart={(e) => (list ? list.onGrab(e) : dnd?.start(e, dndId!, dndKind!))}
				ondragend={() => (list ? list.onEnd() : dnd?.end())}
			>
				<Icon icon="mdi:drag" width="16" height="16" />
			</span>
		{/if}
		{#snippet heading()}
			<span class="heading">
				{#if title}<span class="title">{title}</span>{/if}
				{#if summary}<span class="summary">{summary}</span>{/if}
				{#if badge !== undefined}<span class="badge">{badge}</span>{/if}
			</span>
		{/snippet}
		{#if collapsible}
			<button class="disclose" onclick={() => (userOpen = !userOpen)} aria-expanded={open}>
				{@render heading()}
				<span class="chev" class:open><Icon icon="mdi:chevron-down" width="18" height="18" /></span>
			</button>
		{:else}
			<div class="disclose static">{@render heading()}</div>
		{/if}

		{#if controls}
			<div class="options-wrap">
				<button
					class="cog"
					class:active={optionsOpen}
					aria-label={t('Options')}
					title={t('Options')}
					onclick={() => (optionsOpen = !optionsOpen)}
				>
					<Icon icon="mdi:cog-outline" width="16" height="16" />
				</button>
				{#if optionsOpen}
					<button
						class="backdrop"
						aria-label={t('Close options')}
						onclick={() => (optionsOpen = false)}
					></button>
					<div class="options">{@render controls()}</div>
				{/if}
			</div>
		{/if}

		<button class="del" onclick={onDelete} aria-label={t('Delete')} title={t('Delete')}>
			<Icon icon="mdi:close" width="16" height="16" />
		</button>
	</div>

	{#if open && children}
		<div class="body">{@render children()}</div>
	{/if}
</div>

<style>
	.block {
		position: relative;
		border: 1px solid var(--panel-line);
		border-radius: 8px;
		background: color-mix(in srgb, var(--panel-card) 55%, transparent);
	}
	.grip {
		cursor: grab;
	}
	.grip:active {
		cursor: grabbing;
	}
	/* Drop indicators: a line above/below for before/after, a ring for inside.
	   The lines are always present but transparent, so they fade in/out instead
	   of snapping (and there's no glow). */
	.block::before,
	.block::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		height: 2px;
		border-radius: 1px;
		background: var(--accent);
		opacity: 0;
		transition: opacity 0.09s ease;
		pointer-events: none;
		z-index: 5;
	}
	/* Sit dead-centre in the gap between items (containers set --dnd-gap), so a
	   block's "after" line and the next block's "before" line coincide into one. */
	.block::before {
		top: calc(var(--dnd-gap, 0.5rem) / -2 - 1px);
	}
	.block::after {
		bottom: calc(var(--dnd-gap, 0.5rem) / -2 - 1px);
	}
	.block.drop-before::before,
	.block.drop-after::after {
		opacity: 1;
	}
	.block.drop-inside {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
		background: color-mix(in srgb, var(--accent) 9%, transparent);
	}
	/* A row is the only real container — a box. */
	.block--row {
		border-color: color-mix(in srgb, var(--panel-line) 100%, var(--color-secondary) 18%);
		background: color-mix(in srgb, var(--panel-card) 78%, transparent);
	}
	/* A real column (2+ cards) is a container: a subtly tinted box holding its
	   header plus indented cards — so it reads differently from a plain card
	   (single cards render flat, without this wrapper). */
	.block--column {
		border-color: color-mix(in srgb, var(--panel-line) 100%, var(--accent) 22%);
		background: color-mix(in srgb, var(--accent) 5%, transparent);
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.4rem 0.5rem;
	}
	/* Every header control is a flex-centered box around a 16–18px icon, so the
	   grip, chevron, cog and close all sit on one centered line. */
	.grip {
		display: flex;
		align-items: center;
		cursor: grab;
		color: var(--color-secondary);
		padding: 0 0.05rem;
		user-select: none;
		touch-action: none;
	}
	.grip:active {
		cursor: grabbing;
	}
	.disclose {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		flex: 1;
		min-width: 0;
		background: none;
		border: none;
		color: var(--color-primary);
		font: inherit;
		cursor: pointer;
		text-align: left;
		padding: 0;
	}
	.disclose.static {
		cursor: default;
	}
	/* Text next to text aligns on the shared baseline (how words read), not by
	   box-centering — that's what kept a title and its subtitle/badge looking a
	   pixel off. The pill/badge, which isn't text, re-centers itself. */
	.heading {
		display: flex;
		align-items: baseline;
		gap: 0.45rem;
		min-width: 0;
	}
	.chev {
		flex: none;
		display: flex;
		align-items: center;
		color: var(--color-secondary);
		transition: transform 0.15s;
	}
	.chev.open {
		transform: rotate(180deg);
	}
	/* Titles are the block's identity — always the primary ink, never greyed.
	   The parent title is largest, so a row never reads smaller than its cards. */
	.title {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-primary);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.block--column .title {
		font-size: 0.8rem;
		font-weight: 500;
	}
	.summary {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-size: 0.85rem;
		color: var(--color-secondary);
	}
	.block--column .summary {
		font-size: 0.78rem;
	}
	.badge {
		flex: none;
		align-self: center;
		font-size: 0.72rem;
		line-height: 1.4;
		color: var(--color-secondary);
		background: var(--panel-input);
		border-radius: 999px;
		padding: 0.05rem 0.45rem;
	}
	.options-wrap {
		position: relative;
		flex: none;
		display: flex;
	}
	.cog {
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border: none;
		border-radius: 6px;
		background: none;
		color: var(--color-secondary);
		cursor: pointer;
		transition:
			color 0.15s,
			background 0.15s;
	}
	.cog:hover,
	.cog.active {
		color: var(--color-primary);
		background: var(--panel-input);
	}
	.backdrop {
		position: fixed;
		inset: 0;
		z-index: 30;
		background: none;
		border: none;
		cursor: default;
	}
	.options {
		position: absolute;
		z-index: 31;
		top: calc(100% + 4px);
		right: 0;
		min-width: 210px;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		padding: 0.7rem;
		background: var(--panel-card);
		border: 1px solid var(--panel-line);
		border-radius: 9px;
		box-shadow: 0 10px 28px rgba(0, 0, 0, 0.5);
	}
	.del {
		flex: none;
		display: grid;
		place-items: center;
		width: 26px;
		height: 26px;
		border: none;
		border-radius: 6px;
		background: none;
		color: var(--color-secondary);
		cursor: pointer;
	}
	.del:hover {
		color: var(--color-red);
		background: var(--panel-input);
	}
	/* Children sit indented under the header, behind a rule, so the header→content
	   relationship reads at a glance at every level (columns under a row, cards
	   under a column). */
	.body {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		border-left: 2px solid var(--panel-line);
		margin: 0 0.5rem 0.5rem;
		padding: 0 0 0 0.6rem;
	}
	.block--column > .body {
		margin-bottom: 0.25rem;
	}
</style>
