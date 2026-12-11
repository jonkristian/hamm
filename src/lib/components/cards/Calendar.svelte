<script lang="ts">
	import { cardScale } from '$lib/types';
	import type { CardItem } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';
	import { dayjs } from '$lib/time';
	import {
		fetchCalendar,
		formatCalendarEvents,
		getColorByIndex,
		type CalendarDay,
		type CalendarEntityConfig
	} from '$lib/calendar';
	import CalendarItem from './CalendarItem.svelte';

	let { item }: { item: CardItem } = $props();

	const entities = $derived(
		(Array.isArray(item.entities) ? item.entities : []) as CalendarEntityConfig[]
	);
	const days = $derived(item.days ?? 1);

	let results = $state<CalendarDay[]>([]);
	let error = $state<string | null>(null);

	/** Bumped per effect run, so a slow reply from a previous configuration can't
	    land after a newer one and put the old events back. */
	let generation = 0;

	async function load(refresh = false) {
		const mine = generation;
		try {
			const all = await Promise.all(
				entities.map((entity, index) =>
					fetchCalendar(entity, days, entity.color ?? getColorByIndex(index), refresh)
				)
			);
			if (mine !== generation) return;
			results = formatCalendarEvents(all.flat());
			error = null;
		} catch (e) {
			if (mine !== generation) return;
			error = e instanceof Error ? e.message : 'Calendar error';
		}
	}

	$effect(() => {
		// Re-run whenever the configured entities/days change, and refresh periodically.
		void entities;
		void days;
		generation++;
		load();
		// Forced, or the query returns what it cached at load and the mirror shows
		// the same day forever.
		const id = setInterval(() => load(true), 30_000);
		return () => clearInterval(id);
	});
</script>

<div class="card calendar" style:--card-scale={cardScale(item.size)}>
	{#if error}
		<p class="error">{error}</p>
	{:else}
		{#each results as day, dayIdx (day.date)}
			<div class="day idx-{dayIdx}">
				<header class="header">
					{#if dayjs(day.date).isToday()}
						<h2 class="title">{t('today')}</h2>
					{:else}
						<h2 class="title">{dayjs(day.date).format('dddd')}</h2>
						<span class="date">{dayjs(day.date).format('DD/MM')} • {dayjs(day.date).fromNow()}</span
						>
					{/if}
				</header>
				<div class="events">
					{#each day.events as event, i (event.entity_id + '|' + (event.start.dateTime ?? event.start.date) + '|' + i)}
						<CalendarItem {dayIdx} {event} />
					{/each}
				</div>
			</div>
		{/each}
	{/if}
</div>

<style>
	.calendar {
		display: flex;
		flex-direction: column;
		gap: var(--space-md);
	}
	.day {
		margin-bottom: 1rem;
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
	.header {
		display: flex;
		flex-direction: row;
		align-items: baseline;
		gap: var(--space-md);
		margin-bottom: var(--space-sm);
	}
	.title {
		/* Day names are lowercase in Norwegian; capitalised here as a deliberate
		   aesthetic choice, and correct already in English. */
		text-transform: capitalize;
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: var(--space-md);
		font-size: var(--card-heading);
		font-weight: var(--w-medium);
	}
	.date {
		color: var(--color-secondary);
		font-size: var(--card-subtext);
		font-weight: 600;
	}
	.idx-0 .title {
		font-weight: var(--w-semibold);
	}
	.events {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
</style>
