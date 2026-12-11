<script lang="ts">
	import Icon from '@iconify/svelte';
	import type { CalendarEvent } from '$lib/calendar';
	import { dayjs } from '$lib/time';

	let { event, dayIdx }: { event: CalendarEvent; dayIdx: number } = $props();

	// The Media Tracker integration stashes JSON metadata in the location field.
	const meta = $derived.by(() => {
		try {
			return event.location ? JSON.parse(event.location) : null;
		} catch {
			return null;
		}
	});
	const isMediaTracker = $derived(!!meta && meta.host !== undefined);
	const time = $derived(event.start.dateTime ? dayjs(event.start.dateTime).format('H:mm') : '');
</script>

<div class="event idx-{dayIdx}" style="--event-color: {event.color}">
	<header class="header">
		<span class="dot"></span>
		{#if event.show_time && time}
			<p class="time">{time}</p>
		{/if}
		<h1 class="title">{event.summary}</h1>
		{#if isMediaTracker && event.show_rating && meta.tmdb_rating}
			<small class="rating"><Icon icon="mdi:star" /> {meta.tmdb_rating.toFixed(1)}</small>
		{/if}
	</header>

	{#if event.show_description === 'all' && event.description}
		<p class="description">{event.description}</p>
	{:else if event.show_description === 'next' && event.type_count === 1 && event.description}
		<p class="description">{event.description}</p>
	{/if}
</div>

<style>
	.event {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.header {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: var(--space-sm);
	}
	/* Same scale as the transport card: heading lg, content sm, subtext xs. An
	   event is content, so it sits a clear step below the day it falls under
	   rather than the hair's breadth md left between them. */
	.title {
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
	.dot {
		background-color: var(--event-color);
		width: 12px;
		height: 12px;
		border-radius: 50%;
		flex: none;
	}
	.description {
		color: var(--color-secondary);
		font-size: var(--card-subtext);
		max-width: 48ch;
		margin-bottom: var(--space-md);
		margin-left: 22px;
	}
	.rating {
		color: var(--color-yellow);
		display: inline-flex;
		align-items: center;
		gap: 2px;
	}
</style>
