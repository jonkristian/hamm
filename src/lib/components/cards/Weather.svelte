<script lang="ts">
	import Icon from '@iconify/svelte';
	import { cardScale } from '$lib/types';
	import type { CardItem, ForecastEntry } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';
	import { dayjs } from '$lib/time';
	import { getForecast } from '$lib/remote/ha.remote';
	import { ha } from '$lib/stores/ha.svelte';

	/** Forecasts move on the hour at best, so this is generous already. */
	const REFRESH_MS = 15 * 60 * 1000;

	let { item }: { item: CardItem } = $props();

	const icons: Record<string, string> = {
		'clear-night': 'mdi:weather-night',
		cloudy: 'mdi:weather-cloudy',
		fog: 'mdi:weather-fog',
		hail: 'mdi:weather-hail',
		lightning: 'mdi:weather-lightning',
		'lightning-rainy': 'mdi:weather-lightning-rainy',
		partlycloudy: 'mdi:weather-partly-cloudy',
		pouring: 'mdi:weather-pouring',
		rainy: 'mdi:weather-rainy',
		snowy: 'mdi:weather-snowy',
		'snowy-rainy': 'mdi:weather-snowy-rainy',
		sunny: 'mdi:weather-sunny',
		windy: 'mdi:weather-windy',
		'windy-variant': 'mdi:weather-windy-variant',
		exceptional: 'mdi:earth'
	};

	function cardinal(angle: number, format?: 'icons' | 'both'): string {
		const arrows = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
		const names = [
			'north',
			'north-east',
			'east',
			'south-east',
			'south',
			'south-west',
			'west',
			'north-west'
		];
		const i = Math.round(angle / 45) % 8;
		if (format === 'icons') return arrows[i];
		if (format === 'both') return `${arrows[i]}${t(names[i])}`;
		return t(names[i]);
	}

	const attrs = $derived(item.attributes ?? {});
	/** Undefined state = the configured entity doesn't exist (or hasn't arrived). */
	const live = $derived(item.state !== undefined);

	/** Just the degree sign — the C/F letter is dropped to save width. */
	const tempUnit = $derived((attrs.temperature_unit ?? '°').replace(/[a-z]/gi, ''));
	/** Localised, compact wind unit (km/h → km/t in nb); rendered with no
	    leading space, so "11.2km/t". */
	const windUnit = $derived(t(attrs.wind_speed_unit ?? ''));

	const HERO: Record<string, string> = { small: 'var(--hero-sm)', large: 'var(--hero-lg)' };
	const heroSize = $derived(HERO[item.size as string] ?? 'var(--hero-md)');

	/** Optional indoor reading, shown beside the outdoor one so the two compare
	    at a glance. Any sensor will do; it's read straight from the store rather
	    than routed through the card's own entity. */
	const indoor = $derived(
		typeof item.indoor_entity === 'string' ? ha.get(item.indoor_entity) : undefined
	);
	const indoorTemp = $derived(
		indoor && indoor.state !== 'unavailable' && indoor.state !== 'unknown'
			? indoor.state
			: undefined
	);
	const indoorUnit = $derived(
		((indoor?.attributes?.unit_of_measurement as string) ?? '°').replace(/[a-z]/gi, '')
	);

	let forecast = $state<ForecastEntry[]>([]);

	$effect(() => {
		const entityId = typeof item.entity_id === 'string' ? item.entity_id : '';
		if (!entityId || item.show_forecast !== true) {
			forecast = [];
			return;
		}
		let alive = true;
		const load = async (refresh = false) => {
			const query = getForecast({ entityId, type: 'daily' });
			// Remote queries cache by argument for the life of the page, so without
			// this the interval re-reads the same answer and the forecast is stuck on
			// whatever was true when the mirror last booted.
			if (refresh) await query.refresh();
			const days = await query;
			if (alive) forecast = days;
		};
		void load();
		const id = setInterval(() => load(true), REFRESH_MS);
		return () => {
			alive = false;
			clearInterval(id);
		};
	});
</script>

<div class="card weathercard" style:--card-scale={cardScale(item.size)}>
	{#if !live}
		<p class="offline">{t('weather_unavailable')}</p>
	{:else}
		<header class="header">
			{#if attrs.temperature !== undefined}
				<h1 class="temp tnum" class:bold={item.bold === true} style:font-size={heroSize}>
					{attrs.temperature}<span class="unit">{attrs.temperature_unit}</span>
				</h1>
			{/if}
			<span class="cloud" style:font-size={heroSize}>
				<Icon color="var(--color-blue)" icon={icons[item.state] ?? 'mdi:weather-cloudy'} />
			</span>
			{#if indoorTemp !== undefined}
				<p class="indoor">
					<span class="indoor-temp tnum">{indoorTemp}{indoorUnit}</span>
					<span class="indoor-label">{t('indoor')}</span>
				</p>
			{/if}
		</header>
		<footer class="footer">
			{#if attrs.humidity !== undefined}
				<p><Icon icon="mdi:water-percent" /> {attrs.humidity}<span class="unit">%</span></p>
			{/if}
			{#if attrs.wind_bearing !== undefined}
				<p>
					{cardinal(attrs.wind_bearing, 'both')}
					{attrs.wind_speed}<span class="unit">{windUnit}</span>
				</p>
			{/if}
			{#if attrs.pressure !== undefined}
				<p>
					<Icon icon="mdi:weather-windy-variant" />
					{attrs.pressure}<span class="unit">{attrs.pressure_unit}</span>
				</p>
			{/if}
		</footer>

		{#if forecast.length}
			<div class="forecast">
				{#each forecast as day, i (day.datetime ?? i)}
					<div class="forecast-item">
						<Icon icon={icons[day.condition ?? ''] ?? 'mdi:weather-cloudy'} />
						<p class="day">{dayjs(day.datetime).format('dddd')}</p>
						<small class="low">{day.templow}{tempUnit}</small>
						<small class="high">{day.temperature}{tempUnit}</small>
						<small class="speed">
							{#if day.wind_bearing !== undefined}
								{cardinal(day.wind_bearing, 'icons')}
								{day.wind_speed}<span class="unit">{windUnit}</span>
							{/if}
						</small>
					</div>
				{/each}
			</div>
		{/if}
	{/if}
</div>

<style>
	.header {
		display: flex;
		flex-direction: row;
		align-items: center;
		column-gap: var(--space-lg);
	}
	.temp {
		/* Align the big tabular number onto the same left gutter as the footer
		   (large figures carry extra left side-bearing). */
		margin-left: -0.06em;
	}
	.temp.bold {
		font-weight: var(--w-bold);
	}
	.temp .unit {
		font-size: 0.4em;
		font-weight: var(--w-regular);
		color: var(--color-secondary);
		margin-left: 0.1em;
		/* Sit the unit's top at the top of the big number (≈ its cap height). */
		vertical-align: 1.05em;
	}
	/* Anchored to the far edge so it reads as the outdoor temperature's
	   counterpart rather than a third item crowding the icon. */
	.indoor {
		margin-left: auto;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		line-height: 1.1;
		color: var(--color-secondary);
	}
	/* The degree sign rides at full size: the smaller `.unit` treatment is for
	   lettered units like km/t and hPa, and a degree glyph already sits high and
	   small — shrinking it left it floating off the number. */
	.indoor-temp {
		font-size: var(--card-content);
		font-weight: var(--w-bold);
		color: var(--color-primary);
	}
	.indoor-label {
		font-size: var(--card-subtext);
		color: var(--color-grey);
	}
	.cloud {
		animation: nudge 5s infinite;
		transform: translate3d(0, 0, 0);
		backface-visibility: hidden;
	}
	/* Size the cloud to the hero so it tracks the temperature and never makes
	   the header taller than the number's line box (keeps columns aligned). */
	.cloud :global(svg) {
		display: block;
		/* Roughly the digits' cap height. A glyph fills its em box where numerals
		   only reach about 0.7 of it, so matching the font size outright made the
		   icon read as heavier than the temperature beside it. */
		width: 0.65em;
		height: 0.65em;
	}
	.footer {
		display: flex;
		flex-direction: row;
		align-items: center;
		flex-wrap: wrap;
		justify-content: space-between;
		column-gap: var(--space-md);
		row-gap: var(--space-sm);
		margin-top: var(--space-sm);
		color: var(--color-secondary);
		font-size: var(--card-content);
	}
	.footer p {
		/* On the item, not the row: app.css sizes `.mirror p` directly and a rule
		   matching the element beats anything inherited from its parent. */
		font-size: var(--card-content);
		display: flex;
		align-items: center;
		column-gap: var(--space-xs);
		/* Keep a metric on one line — wrap between metrics, never mid-unit. */
		white-space: nowrap;
	}
	.offline {
		color: var(--color-secondary);
	}
	.forecast {
		list-style: none;
		padding: 0;
		/* Match the column's card-to-card gap so the forecast list lines up with
		   the next card in the neighbouring column. */
		margin-top: var(--card-gap, var(--space-md));
	}
	/* Condition icon + day fill the left; each value column is fixed to fit its
	   widest value (temps "18.7°", wind "↑18.7km/t") and right-aligned with
	   tabular figures, so digits line up cleanly row-to-row. */
	.forecast-item {
		display: grid;
		grid-template-columns: auto 1fr 3em 3em 5.5em;
		align-items: center;
		column-gap: var(--space-md);
		margin-bottom: var(--space-sm);
		font-size: var(--card-content);
		/* Never break a value mid-unit; the whole row stays on one line. */
		white-space: nowrap;
	}
	.forecast-item .low {
		color: var(--color-grey);
	}
	.forecast-item small {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		text-align: right;
		font-variant-numeric: tabular-nums;
	}
	/* Lettered units sit a touch smaller than their value, with a hair of gap. */
	.footer .unit,
	.forecast-item .unit {
		font-size: 0.82em;
	}
	.forecast-item .unit {
		margin-left: 0.3em;
	}
	.footer .unit {
		margin-left: 0.08em;
	}
	/* The condition icon renders at a fixed size so it doesn't scale to the
	   glyph's own box or get squished by the grid. */
	.forecast-item :global(svg) {
		flex: none;
		width: 1.2em;
		height: 1.2em;
	}
	.forecast-item .day {
		/* Day names are lowercase in Norwegian; capitalised here as a deliberate
		   aesthetic choice, and correct already in English. */
		text-transform: capitalize;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	@keyframes nudge {
		0%,
		100% {
			transform: translate(0, 0);
		}
		50% {
			transform: translate(10px, 0);
		}
		80% {
			transform: translate(0, 0);
		}
	}
</style>
