<script lang="ts">
	import { onMount } from 'svelte';
	import { cardScale } from '$lib/types';
	import type { CardItem } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';
	import { dayjs } from '$lib/time';

	let { item }: { item: CardItem } = $props();

	let now = $state(new Date());
	onMount(() => {
		const id = setInterval(() => (now = new Date()), 1000);
		return () => clearInterval(id);
	});

	const week = $derived(dayjs(now).week());
	/* Split so the weekday can be capitalised on its own — `text-transform` would
	   otherwise take the month with it, and "19. Juli" is a step further from
	   Norwegian than the deliberate choice to capitalise the day. */
	const weekday = $derived(dayjs(now).format('dddd'));
	const date = $derived(dayjs(now).format('DD. MMMM YYYY'));
	const time = $derived(dayjs(now).format('HH:mm'));
	const second = $derived(dayjs(now).format('ss'));

	const HERO: Record<string, string> = { small: 'var(--hero-sm)', large: 'var(--hero-lg)' };
	const heroSize = $derived(HERO[item.size as string] ?? 'var(--hero-md)');
</script>

<div class="card datetime" style:--card-scale={cardScale(item.size)}>
	<header class="header">
		<h1 class="time tnum" class:bold={item.bold === true} style:font-size={heroSize}>{time}</h1>
		{#if item.show_seconds === true}
			<span class="second tnum">{second}</span>
		{/if}
	</header>
	<footer class="footer">
		<p class="date"><span class="weekday">{weekday}</span> {date}</p>
		<p class="week">{t('week', { number: week })}</p>
	</footer>
</div>

<style>
	.header {
		display: flex;
		flex-direction: row;
		align-items: flex-start;
		gap: var(--space-xs);
	}
	.footer {
		display: flex;
		column-gap: var(--space-sm);
		margin-top: var(--space-sm);
		color: var(--color-secondary);
		font-size: var(--card-heading);
	}
	.date {
		/* On the item, not the row: app.css sizes `.mirror p` directly and a rule
		   matching the element beats anything inherited from its parent. */
		font-size: var(--card-heading);
	}
	.weekday {
		/* Day names are lowercase in Norwegian; capitalised here as a deliberate
		   aesthetic choice, and correct already in English. */
		text-transform: capitalize;
	}
	.week {
		color: var(--color-grey);
	}
	.time {
		font-size: var(--hero-md);
		/* Large tabular figures carry extra left side-bearing, so the number reads
		   as indented vs the date below. Nudge it back onto the same gutter. */
		margin-left: -0.04em;
	}
	.time.bold {
		font-weight: var(--w-bold);
	}
	.second {
		color: var(--accent);
		/* Its own step rather than one of the three card roles — but still bound to
		   the card's Size so the whole clock grows together. */
		font-size: calc(var(--text-size-xl) * var(--card-scale));
		font-weight: var(--w-medium);
		line-height: 1.4;
	}
</style>
