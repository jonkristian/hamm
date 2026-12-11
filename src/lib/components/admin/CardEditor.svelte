<script lang="ts">
	import Icon from '@iconify/svelte';
	import type { Snippet } from 'svelte';
	import type { CardView, ComponentName } from '$lib/types';
	import { getLayoutDraft } from '$lib/layoutDraft/index.svelte';
	import { getLayoutDnd, type DndKind } from './layoutDnd.svelte';
	import { CARD_SCHEMAS } from '$lib/cardSchemas';
	import FieldControl from './FieldControl.svelte';
	import EntitiesField from './EntitiesField.svelte';
	import Toggle from './Toggle.svelte';
	import { t } from '$lib/i18n/index.svelte';

	let {
		card = $bindable(),
		components,
		dropId,
		dropKind,
		columnControls,
		onDeleteColumn
	}: {
		/** Bound, so edits write straight onto the draft's card. */
		card: CardView;
		components: ComponentName[];
		// The grip always drags this card (kind 'card'). The drop target, though,
		// depends: an inner card is a flat before/after target ('card'); a root
		// card (a one-card column) is a column-item, so it drops as the COLUMN
		// (nest zones — edges place standalone, middle joins).
		dropId?: string;
		dropKind?: DndKind;
		// Root-card mode: a one-card column renders as a bare card. It carries the
		// column's sizing (in a cog) and its delete removes the column.
		columnControls?: Snippet;
		onDeleteColumn?: () => void;
	} = $props();

	const draft = getLayoutDraft();
	const dnd = getLayoutDnd();

	const isRoot = $derived(!!onDeleteColumn);
	const dId = $derived(dropId ?? card.id);
	const dKind = $derived(dropKind ?? 'card');
	const mode = $derived(dnd.draggedKind === 'card' && dKind === 'column' ? 'nest' : 'flat');
	const over = $derived(dnd.overId === dId && dnd.draggedId !== card.id ? dnd.dropPos : null);
	let columnOptionsOpen = $state(false);
	let open = $state(false);

	const schema = $derived(CARD_SCHEMAS[card.component as ComponentName] ?? []);
	const summary = $derived(
		(card.config.entity_id as string) ??
			(Array.isArray(card.config.entities) ? `${card.config.entities.length} entities` : '')
	);

	function remove() {
		if (confirm(t('Delete this card?'))) draft.remove(card.id);
	}

	/** Picking an entity may also pick the card type, so that edit goes through the draft. */
	function fieldChanged(key: string) {
		if (key === 'entity_id')
			draft.setCardEntity(card.id, card.config.entity_id as string | undefined);
	}
</script>

<div
	class="card-editor"
	class:drop-before={over === 'before'}
	class:drop-after={over === 'after'}
	class:drop-inside={over === 'inside'}
	role="group"
	ondragover={(e) => dnd.over(e, dId, mode, dKind)}
	ondragleave={(e) => dnd.leave(e)}
	ondrop={(e) => {
		e.preventDefault();
		e.stopPropagation();
		dnd.drop(dId, dKind);
	}}
>
	<div class="head">
		<span
			class="grip"
			aria-label={t('Drag to reorder card')}
			draggable="true"
			role="button"
			tabindex="-1"
			ondragstart={(e) => dnd.start(e, card.id, 'card')}
			ondragend={() => dnd.end()}
		>
			<svg width="8" height="14" viewBox="0 0 8 14" fill="currentColor">
				<circle cx="2" cy="3" r="1.1" /><circle cx="6" cy="3" r="1.1" />
				<circle cx="2" cy="7" r="1.1" /><circle cx="6" cy="7" r="1.1" />
				<circle cx="2" cy="11" r="1.1" /><circle cx="6" cy="11" r="1.1" />
			</svg>
		</span>
		<button class="expand" onclick={() => (open = !open)}>
			<span class="title">{card.component}</span>
			{#if summary}<span class="summary">{summary}</span>{/if}
		</button>
		<Toggle checked={card.enabled} title={t('Enabled')} onchange={(v) => (card.enabled = v)} />
		{#if columnControls}
			<div class="options-wrap">
				<button
					class="cog"
					class:active={columnOptionsOpen}
					aria-label={t('Sizing')}
					title={t('Sizing')}
					onclick={() => (columnOptionsOpen = !columnOptionsOpen)}
				>
					<Icon icon="mdi:cog-outline" width="16" height="16" />
				</button>
				{#if columnOptionsOpen}
					<button
						class="backdrop"
						aria-label={t('Close')}
						onclick={() => (columnOptionsOpen = false)}
					></button>
					<div class="options">{@render columnControls()}</div>
				{/if}
			</div>
		{/if}
		{#if onDeleteColumn}
			<button class="hdel" aria-label={t('Delete')} title={t('Delete')} onclick={onDeleteColumn}>
				<Icon icon="mdi:close" width="16" height="16" />
			</button>
		{/if}
	</div>

	{#if open}
		<div class="body">
			<label class="component-select">
				<span class="lbl">{t('Type')}</span>
				<select bind:value={card.component}>
					{#each components as c (c)}<option value={c}>{c}</option>{/each}
				</select>
			</label>

			{#each schema as field (field.key)}
				{#if field.type === 'entities'}
					<EntitiesField {field} config={card.config} onchange={() => {}} />
				{:else}
					<FieldControl {field} config={card.config} onchange={() => fieldChanged(field.key)} />
				{/if}
			{/each}

			{#if !isRoot}
				<button class="delete" onclick={remove}>{t('Delete card')}</button>
			{/if}
		</div>
	{/if}
</div>

<style>
	.card-editor {
		position: relative;
		border: 1px solid var(--panel-line);
		border-radius: 10px;
		background: var(--panel-card);
	}
	.card-editor::before,
	.card-editor::after {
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
	.card-editor::before {
		top: calc(var(--dnd-gap, 0.4rem) / -2 - 1px);
	}
	.card-editor::after {
		bottom: calc(var(--dnd-gap, 0.4rem) / -2 - 1px);
	}
	.card-editor.drop-before::before,
	.card-editor.drop-after::after {
		opacity: 1;
	}
	.card-editor.drop-inside {
		outline: 2px solid var(--accent);
		outline-offset: 2px;
		background: color-mix(in srgb, var(--accent) 9%, transparent);
	}
	.head {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.4rem 0.6rem;
	}
	.options-wrap {
		position: relative;
		flex: none;
		display: flex;
	}
	.cog,
	.hdel {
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
	.cog:hover,
	.cog.active {
		color: var(--color-primary);
		background: var(--panel-input);
	}
	.hdel:hover {
		color: var(--color-red);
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
	.grip {
		display: flex;
		align-items: center;
		justify-content: center;
		cursor: grab;
		color: var(--color-secondary);
		font-size: 0.8rem;
		line-height: 1;
		align-self: stretch;
	}
	.expand {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		background: none;
		border: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
		flex: 1;
		text-align: left;
		min-width: 0;
	}
	.title {
		font-weight: 500;
	}
	.summary {
		font-size: 0.8rem;
		color: var(--color-secondary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 0.55rem;
		padding: 0 0.6rem 0.65rem;
	}
	.lbl {
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-secondary);
	}
	.component-select {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	select {
		background: var(--panel-input);
		color: var(--color-primary);
		border: 1px solid var(--panel-line);
		border-radius: 7px;
		padding: 0.45rem 0.55rem;
		font: inherit;
	}
	.delete {
		align-self: flex-start;
		background: none;
		border: 1px solid var(--panel-line);
		color: var(--color-red);
		border-radius: 7px;
		padding: 0.4rem 0.8rem;
		font: inherit;
		cursor: pointer;
	}
</style>
