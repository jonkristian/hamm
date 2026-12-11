<script lang="ts">
	import Icon from '@iconify/svelte';
	import { cardScale } from '$lib/types';
	import type { CardItem } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';
	import { icon } from '$lib/icons';

	let { item }: { item: CardItem } = $props();

	const entities = $derived(Array.isArray(item.entities) ? item.entities : []);

	function iconFor(entity: CardItem): string {
		if (entity.icon) return icon(entity.icon);
		if (entity.attributes?.icon) return icon(entity.attributes.icon);
		if (entity.entity_id?.startsWith('light')) return 'mdi:ceiling-light';
		return '';
	}

	/** Turn "binary_sensor.loft_sliding_door" into "Loft Sliding Door". */
	function humanize(entityId: string | undefined): string {
		const name = entityId?.split('.')[1] ?? entityId ?? t('missing_name');
		return name.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
	}

	function nameFor(entity: CardItem): string {
		return entity.title ?? entity.attributes?.friendly_name ?? humanize(entity.entity_id);
	}
</script>

<div class="card entities" style:--card-scale={cardScale(item.size)}>
	{#each entities as entity, i (entity.entity_id ?? i)}
		<div class="entity">
			{#if iconFor(entity)}
				<Icon height={32} icon={iconFor(entity)} />
			{/if}
			<header class="header">
				<h1 class="title">{nameFor(entity)}</h1>
				<p class="state">
					{#if entity.state === undefined}
						—
					{:else}
						{#if entity.prefix}<span class="affix before">{entity.prefix}</span>{/if}
						{entity.state === 'on'
							? (entity.state_true ?? t(entity.state))
							: (entity.state_false ?? t(entity.state))}
						{#if entity.suffix}<span class="affix after">{entity.suffix}</span>{/if}
					{/if}
				</p>
			</header>
		</div>
	{/each}
</div>

<style>
	.entities {
		display: flex;
		flex-direction: column;
		/* On the list, not each row: a margin on the row leaves a trailing gap
		   under the last one that the card then has to absorb. */
		gap: var(--space-md);
	}
	.entity {
		display: flex;
		flex-direction: row;
		gap: var(--space-sm);
		align-items: center;
	}
	.header {
		display: flex;
		flex-direction: row;
		gap: var(--space-lg);
		align-items: baseline;
		justify-content: space-between;
		width: 100%;
	}
	.title {
		font-size: var(--card-heading);
		/* Long titles cut with an ellipsis rather than wrapping — a card's rows
		   stay one line tall, so the list keeps its rhythm. min-width:0 because a
		   flex item won't shrink below its content without it. */
		flex: 1;
		min-width: 0;
		/* clip, not hidden: `hidden` clips both axes, and with .mirror's
		   line-height of 1 the line box ends at the baseline — so descenders got
		   sliced off. `clip` is the one overflow value that lets the other axis
		   stay visible; `hidden` would force it to compute as auto and clip
		   anyway. */
		overflow-x: clip;
		overflow-y: visible;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--w-medium);
	}
	.state {
		font-size: var(--card-content);
		color: var(--color-secondary);
		font-weight: var(--w-medium);
		white-space: nowrap;
	}
	/* A unit or currency sits a touch smaller than the value it qualifies, the
	   same treatment the weather card gives km/t and hPa. The gap is here rather
	   than typed into the field, where a leading space is easy to lose. */
	.affix {
		font-size: 0.82em;
	}
	.affix.before {
		margin-right: 0.2em;
	}
	.affix.after {
		margin-left: 0.2em;
	}
</style>
