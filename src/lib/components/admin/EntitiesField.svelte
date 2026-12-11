<script lang="ts">
	import type { Field } from '$lib/cardSchemas';
	import FieldControl from './FieldControl.svelte';
	import EditorBlock from './EditorBlock.svelte';
	import { t } from '$lib/i18n/index.svelte';

	let {
		field,
		config,
		onchange
	}: {
		field: Extract<Field, { type: 'entities' }>;
		config: Record<string, unknown>;
		onchange: () => void;
	} = $props();

	const list = $derived(
		Array.isArray(config[field.key]) ? (config[field.key] as Record<string, unknown>[]) : []
	);

	function add() {
		config[field.key] = [...list, {}];
		onchange();
	}
	function remove(i: number) {
		config[field.key] = list.filter((_, idx) => idx !== i);
		onchange();
	}

	/**
	 * Reordering lives here rather than in the layout's drag-and-drop: this is a
	 * flat array inside one card's config, with none of that system's nesting,
	 * cross-container moves or server round-trip. Order matters — it's the order
	 * the entities appear on the mirror.
	 */
	let dragFrom = $state<number | null>(null);
	let overIndex = $state<number | null>(null);
	let overEdge = $state<'before' | 'after' | null>(null);

	function edgeFor(i: number): 'before' | 'after' | null {
		return overIndex === i && dragFrom !== i ? overEdge : null;
	}

	function onOver(event: DragEvent, i: number) {
		if (dragFrom === null) return;
		event.preventDefault();
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		overIndex = i;
		overEdge = event.clientY < box.y + box.height / 2 ? 'before' : 'after';
	}

	function drop(i: number) {
		const from = dragFrom;
		const edge = overEdge;
		reset();
		if (from === null || edge === null || from === i) return;
		// Target index in the array with the dragged item removed, so dropping
		// below an item lands after it rather than in its place.
		const next = list.filter((_, idx) => idx !== from);
		const insertAt = (edge === 'after' ? i + 1 : i) - (from < i ? 1 : 0);
		next.splice(insertAt, 0, list[from]);
		config[field.key] = next;
		onchange();
	}

	function reset() {
		dragFrom = null;
		overIndex = null;
		overEdge = null;
	}

	/** What the entity is, for the collapsed header — its name, else its id. */
	function summaryFor(item: Record<string, unknown>): string {
		const title = typeof item.title === 'string' ? item.title.trim() : '';
		const id = typeof item.entity_id === 'string' ? item.entity_id.trim() : '';
		if (title && id) return `${title} · ${id}`;
		return title || id || t('empty');
	}
</script>

<div class="entities-field">
	<span class="head">{t(field.label)}</span>
	{#each list as item, i (i)}
		<EditorBlock
			level="column"
			title={`${t(field.itemLabel)} ${i + 1}`}
			summary={summaryFor(item)}
			onDelete={() => remove(i)}
			list={{
				onGrab: (e) => {
					dragFrom = i;
					e.dataTransfer?.setData('text/plain', String(i));
					if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
				},
				onOver: (e) => onOver(e, i),
				onLeave: () => {
					if (overIndex === i) overIndex = null;
				},
				onDrop: () => drop(i),
				onEnd: reset,
				edge: edgeFor(i)
			}}
		>
			<div class="subfields">
				{#each field.fields as sub (sub.key)}
					<FieldControl field={sub} config={item} {onchange} />
				{/each}
			</div>
		</EditorBlock>
	{/each}
	<button class="add" onclick={add}
		>{t('+ Add {{item}}', { item: t(field.itemLabel).toLowerCase() })}</button
	>
</div>

<style>
	.entities-field {
		display: flex;
		flex-direction: column;
		gap: 0.5rem;
		--dnd-gap: 0.5rem;
	}
	.head {
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-secondary);
	}
	.subfields {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		padding: 0.1rem 0 0.4rem;
	}
	.add {
		align-self: flex-start;
		background: var(--panel-input);
		border: 1px solid var(--panel-line);
		border-radius: 7px;
		color: var(--color-primary);
		padding: 0.4rem 0.8rem;
		font: inherit;
		cursor: pointer;
	}
	@media (max-width: 600px) {
		.subfields {
			grid-template-columns: 1fr;
		}
	}
</style>
