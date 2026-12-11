<script lang="ts">
	import { ALIGN, GAPS } from '$lib/types';
	import type { ColumnView, ComponentName } from '$lib/types';
	import { getLayoutDraft } from '$lib/layoutDraft/index.svelte';
	import CardEditor from './CardEditor.svelte';
	import EditorBlock from './EditorBlock.svelte';
	import { t } from '$lib/i18n/index.svelte';

	// Bound, so field edits write straight onto the draft's column.
	let { column = $bindable(), components }: { column: ColumnView; components: ComponentName[] } =
		$props();

	const draft = getLayoutDraft();

	function remove() {
		const n = column.cards.length;
		const msg =
			n === 0
				? t('Delete this column?')
				: n === 1
					? t('Delete this column and its card?')
					: t('Delete this column and its {{n}} cards?', { n });
		if (confirm(msg)) draft.remove(column.id);
	}

	// A column stacks its cards vertically, so align-items lands on the cross
	// axis — this moves them left/right, not up/down. (A row's identical control
	// in GroupEditor really is Top/Middle/Bottom, which is where these came from.)
	const alignLabels: Record<string, string> = {
		start: 'Left',
		center: 'Center',
		end: 'Right',
		stretch: 'Fill width'
	};
	const gapLabels: Record<string, string> = {
		sm: 'Small',
		md: 'Medium',
		lg: 'Large',
		xl: 'X-large'
	};

	// Content preview so a collapsed column still says what it holds. The title is
	// generically "Column" (it's a container), and this is its subtitle — so a
	// one-card column doesn't masquerade as the card itself.
	const preview = $derived(
		column.cards.length === 0
			? t('empty')
			: column.cards.map((c) => (c.config?.entity_id as string) ?? c.component).join(' · ')
	);
</script>

{#snippet sizing()}
	<label class="opt">
		<span>{t('Width')}</span>
		<span class="win">
			<input
				type="number"
				min="0"
				max="100"
				value={column.width}
				onchange={(e) => (column.width = Number(e.currentTarget.value) || 0)}
			/>%
		</span>
	</label>
	<label class="opt">
		<span>{t('Card align')}</span>
		<select
			value={column.align}
			onchange={(e) => {
				const align = e.currentTarget.value as ColumnView['align'];
				// Centre, right and fill all need the column to be wider than its
				// cards; without fill it shrink-wraps them and none of the three can
				// do anything. Turn fill on with them rather than leaving the setting
				// silently inert.
				column.align = align;
				if (align !== 'start') column.grow = true;
			}}
		>
			{#each ALIGN as a (a)}<option value={a}>{t(alignLabels[a])}</option>{/each}
		</select>
	</label>
	{#if column.align === 'start'}
		<!-- Only left-aligned cards work either way: filling gives the column a
		     share of the row with its cards at the left of it, not filling sizes the
		     column to the cards so the row's own justify can place it. Every other
		     align implies filling, so the choice only exists here. -->
		<label class="opt">
			<span>{t('Fill leftover width')}</span>
			<input type="checkbox" bind:checked={column.grow} />
		</label>
	{/if}
	<label class="opt">
		<span>{t('Card gap')}</span>
		<select bind:value={column.gap}>
			{#each GAPS as g (g)}<option value={g}>{t(gapLabels[g])}</option>{/each}
		</select>
	</label>
{/snippet}

{#if column.cards.length === 1}
	<!-- A one-card column IS just a card: render it flat, with the column's sizing
	     in the card's cog and delete removing the column. Real columns (2+ cards)
	     stay boxed, so containers read differently from plain cards. -->
	<CardEditor
		bind:card={column.cards[0]}
		{components}
		columnControls={sizing}
		onDeleteColumn={remove}
		dropId={column.id}
		dropKind="column"
	/>
{:else}
	<EditorBlock
		level="column"
		title={t('Column')}
		summary={preview}
		collapsible={true}
		canDrag={true}
		onDelete={remove}
		controls={sizing}
		dndId={column.id}
		dndKind="column"
	>
		<div class="cards">
			{#each column.cards as card, i (card.id)}
				<CardEditor bind:card={column.cards[i]} {components} />
			{/each}
		</div>
		<button class="add" onclick={() => draft.addCard(column.id)}>{t('+ Add card')}</button>
	</EditorBlock>
{/if}

<style>
	.opt {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.9rem;
		font-size: 0.8rem;
		color: var(--color-secondary);
	}
	.opt select {
		background: var(--panel-input);
		color: var(--color-primary);
		border: 1px solid var(--panel-line);
		border-radius: 6px;
		padding: 0.25rem 0.4rem;
		font: inherit;
		font-size: 0.8rem;
	}
	.win {
		display: inline-flex;
		align-items: center;
		gap: 0.2rem;
		color: var(--color-secondary);
	}
	.win input {
		width: 3rem;
		background: var(--panel-input);
		color: var(--color-primary);
		border: 1px solid var(--panel-line);
		border-radius: 6px;
		padding: 0.2rem;
	}
	.cards {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		--dnd-gap: 0.3rem;
		min-height: 1.4rem;
	}
	.add {
		align-self: flex-start;
		background: var(--panel-input);
		border: 1px dashed var(--panel-line);
		border-radius: 6px;
		color: var(--color-primary);
		padding: 0.3rem 0.7rem;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}
</style>
