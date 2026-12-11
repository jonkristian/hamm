<script lang="ts">
	import type { ComponentName, GroupView } from '$lib/types';
	import { ALIGN, GAPS, JUSTIFY } from '$lib/types';
	import { getLayoutDraft } from '$lib/layoutDraft/index.svelte';
	import ColumnEditor from './ColumnEditor.svelte';
	import EditorBlock from './EditorBlock.svelte';
	import Toggle from './Toggle.svelte';
	import { t } from '$lib/i18n/index.svelte';

	// Bound, so field edits write straight onto the draft's row.
	let { row = $bindable(), components }: { row: GroupView; components: ComponentName[] } = $props();

	const draft = getLayoutDraft();

	function remove() {
		if (confirm(t('Delete this row and everything in it?'))) draft.remove(row.id);
	}

	// Controls declare how the row places its columns; the preview shows the
	// result, so the builder needn't draw the arrangement spatially.
	const justifyLabels: Record<string, string> = {
		start: 'Left',
		center: 'Center',
		end: 'Right',
		between: 'Spread',
		around: 'Even'
	};
	const alignLabels: Record<string, string> = {
		start: 'Top',
		center: 'Middle',
		end: 'Bottom',
		stretch: 'Fill height'
	};
	const gapLabels: Record<string, string> = {
		sm: 'Small',
		md: 'Medium',
		lg: 'Large',
		xl: 'X-large'
	};

	const summary = $derived(
		row.columns.length === 1 ? t('1 column') : t('{{n}} columns', { n: row.columns.length })
	);
</script>

<EditorBlock
	level="row"
	title={t('Row')}
	{summary}
	collapsible={false}
	onDelete={remove}
	dndId={row.id}
	dndKind="row"
>
	{#snippet controls()}
		<label class="opt">
			<span>{t('Columns')}</span>
			<select bind:value={row.justify}>
				{#each JUSTIFY as j (j)}<option value={j}>{t(justifyLabels[j])}</option>{/each}
			</select>
		</label>
		<label class="opt">
			<span>{t('Align')}</span>
			<select bind:value={row.align}>
				{#each ALIGN as a (a)}<option value={a}>{t(alignLabels[a])}</option>{/each}
			</select>
		</label>
		<label class="opt">
			<span>{t('Gap')}</span>
			<select bind:value={row.gap}>
				{#each GAPS as g (g)}<option value={g}>{t(gapLabels[g])}</option>{/each}
			</select>
		</label>
		<label class="opt">
			<span>{t('Wrap columns')}</span>
			<Toggle small checked={row.wrap} onchange={(v) => (row.wrap = v)} />
		</label>
		<label class="opt">
			<span>{t('Spacer row')}</span>
			<Toggle small checked={row.grow} onchange={(v) => (row.grow = v)} />
		</label>
	{/snippet}

	<div class="columns">
		{#each row.columns as column, i (column.id)}
			<ColumnEditor bind:column={row.columns[i]} {components} />
		{/each}
	</div>

	<div class="row-actions">
		<button class="add" onclick={() => draft.addCard(row.id)}>{t('+ Add card')}</button>
		<button class="add" onclick={() => draft.addColumn(row.id)}>{t('+ Add column')}</button>
	</div>
</EditorBlock>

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
	.columns {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		--dnd-gap: 0.35rem;
		min-height: 1.4rem;
	}
	.row-actions {
		display: flex;
		gap: 0.4rem;
	}
	.add {
		background: var(--panel-input);
		border: 1px dashed var(--panel-line);
		border-radius: 7px;
		color: var(--color-primary);
		padding: 0.35rem 0.75rem;
		font: inherit;
		font-size: 0.8rem;
		cursor: pointer;
	}
</style>
