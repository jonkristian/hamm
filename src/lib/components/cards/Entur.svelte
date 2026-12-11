<script lang="ts">
	import Icon from '@iconify/svelte';
	import { cardScale } from '$lib/types';
	import type { CardItem } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';
	import { icon } from '$lib/icons';
	import { dayjs } from '$lib/time';

	let { item }: { item: CardItem } = $props();

	const entities = $derived(Array.isArray(item.entities) ? item.entities : []);

	function humanReadable(dueAt: string, delay: number): string {
		const now = dayjs();
		let due = dayjs(dueAt, 'H:mm');
		if (delay > 0) due = due.add(delay, 'minute');

		if (due.isAfter(now)) return `${t('arrives')} ${due.fromNow()}`;
		if (due.add(120, 'second').isAfter(now)) return `${t('arrived')} ${due.fromNow()}`;
		return `${t('departs')} ${due.add(1, 'day').fromNow()}`;
	}

	function iconFor(entity: CardItem): string {
		return icon(entity.icon ?? entity.attributes?.icon) || 'mdi:map';
	}
</script>

<div class="card routes" style:--card-scale={cardScale(item.size)}>
	{#each entities as entity, i (entity.entity_id ?? i)}
		{@const attrs = entity.attributes ?? {}}
		<div class="route">
			<header class="station">
				<div class="route-icon"><Icon height={32} icon={iconFor(entity)} /></div>
				<h1 class="station-title">
					{entity.title ?? attrs.friendly_name ?? t('missing_name')}
				</h1>
				{#if entity.destination}
					<Icon height={24} icon="mdi:chevron-right" />
					<h2 class="destination-title">{entity.destination}</h2>
				{/if}
			</header>

			<div class="line">
				<div class="line-header">
					<h1 class="line-title">{attrs.route}</h1>
					{#if entity.human_readable}
						<p class="line-hr">{humanReadable(attrs.due_at, attrs.delay)}</p>
					{/if}
				</div>
				<p class="line-time">{attrs.due_at}</p>
			</div>

			{#if entity.show_next && attrs.next_route}
				<div class="line next">
					<header class="line-header">
						<h1 class="line-title">{attrs.next_route}</h1>
						{#if entity.human_readable}
							<p class="line-hr">{humanReadable(attrs.next_due_at, attrs.next_delay)}</p>
						{/if}
					</header>
					<p class="line-time">{attrs.next_due_at}</p>
				</div>
			{/if}
		</div>
	{/each}
</div>

<style>
	.routes {
		display: flex;
		flex-direction: column;
	}
	.route {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
		margin-bottom: var(--space-md);
	}
	.station {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: var(--space-sm);
	}
	.route-icon {
		flex: none;
		display: flex;
		align-items: center;
		color: var(--color-secondary);
	}
	.station-title,
	.destination-title {
		font-size: var(--card-heading);
		font-weight: var(--w-medium);
	}
	/* The time belongs to the route above it, not to the block as a whole —
	   centred against both lines it landed between them, level with neither. */
	.line {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		gap: var(--space-lg);
		justify-content: space-between;
		/* Indent under the title, past the icon column. */
		padding-left: calc(32px + var(--space-sm));
	}
	.line-title {
		font-size: var(--card-content);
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
		font-weight: 400;
	}
	.line-time {
		font-size: var(--card-content);
		/* Match the route heading's line box exactly. Left at `normal` the two
		   sit on different baselines and the time reads a few pixels low. */
		line-height: 1;
	}
	.line-hr {
		font-style: italic;
		font-size: var(--card-subtext);
		color: var(--color-secondary);
	}
</style>
