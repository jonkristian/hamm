<script lang="ts">
	import Icon from '@iconify/svelte';
	import type { CardItem } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';

	let { item, displayBrightness = false }: { item: CardItem; displayBrightness?: boolean } =
		$props();

	const stateIcons: Record<string, string> = {
		problem: 'mdi:flower-tulip',
		ok: 'mdi:flower'
	};

	const attrs = $derived(item.attributes ?? {});
	const units = $derived((attrs.unit_of_measurement_dict ?? {}) as Record<string, string>);

	const problems = $derived(
		typeof attrs.problem === 'string'
			? attrs.problem.split(',').map((p: string) => p.trim().replace(/\s/g, '_'))
			: []
	);

	const known = (v: unknown) => v !== undefined && v !== 'unavailable';

	/**
	 * A plant whose sensor has stopped reporting reads every value as
	 * "unavailable", which also drives its state to `problem`. Left alone that
	 * renders as a bare title under a red icon — indistinguishable from a plant
	 * in genuine trouble, when it usually means a flat battery.
	 */
	const offline = $derived(
		![attrs.moisture, attrs.temperature, attrs.conductivity, attrs.brightness].some(known)
	);
	/** A real problem, as opposed to one the missing sensor invented. */
	const troubled = $derived(item.state === 'problem' && !offline);
</script>

<div class="plant" class:problem={troubled} class:offline>
	<header class="header">
		<Icon icon={offline ? 'mdi:flower-outline' : (stateIcons[item.state] ?? 'mdi:flower')} />
		<h1 class="title">{item.title ?? attrs.friendly_name ?? ''}</h1>
		{#if !offline}
			<ul class="problems">
				<li>
					{#if problems.includes('moisture_high')}<Icon icon="mdi:water-alert" />{/if}
					{#if problems.includes('moisture_low')}<Icon icon="mdi:watering-can" />{/if}
				</li>
				<li>
					{#if problems.includes('conductivity_high')}<Icon icon="mdi:leaf" />{/if}
					{#if problems.includes('conductivity_low')}<Icon icon="mdi:leaf-off" />{/if}
				</li>
			</ul>
		{/if}
	</header>

	{#if offline}
		<p class="unavailable">{t('Sensor unavailable')}</p>
	{:else}
		<ul class="details">
			{#if known(attrs.moisture)}
				<li class="moisture">
					<Icon icon="mdi:water-percent" />
					{attrs.moisture}{units.moisture ?? ''}
				</li>
			{/if}
			{#if known(attrs.temperature)}
				<li class="temperature">
					<Icon icon="mdi:thermometer" />
					{attrs.temperature}{units.temperature ?? ''}
				</li>
			{/if}
			{#if known(attrs.conductivity)}
				<li class="conductivity">
					<Icon icon="mdi:leaf" />
					{attrs.conductivity}
					{units.conductivity ?? ''}
				</li>
			{/if}
			{#if displayBrightness && known(attrs.brightness)}
				<li class="brightness">
					<Icon icon="mdi:white-balance-sunny" />
					{attrs.brightness}
					{units.brightness ?? ''}
				</li>
			{/if}
		</ul>
	{/if}
</div>

<style>
	.plant {
		display: flex;
		flex-direction: column;
		margin-bottom: 1rem;
	}
	/* Warnings ride the title row. Centred against the whole block they lined up
	   with neither the name nor the readings.
	   Sized to the title so the icons, which render at 1em, scale with the text
	   beside them rather than sitting at a fixed pixel height the way they used
	   to — that only looked right at one mirror size. */
	.header {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: var(--space-sm);
		font-size: var(--card-heading);
	}
	.title {
		font-size: var(--card-heading);
		font-weight: var(--w-medium);
		display: flex;
		align-items: center;
		flex-direction: row;
		column-gap: var(--space-sm);
	}
	.header :global(svg) {
		color: var(--color-green);
	}
	.plant.problem .header :global(svg) {
		color: var(--color-red);
	}
	/* A silent sensor isn't an emergency — recede rather than alarm. */
	.plant.offline .header :global(svg),
	.plant.offline .title {
		color: var(--color-secondary);
	}
	.unavailable {
		margin-top: var(--space-xs);
		font-size: var(--card-content);
		color: var(--color-secondary);
	}
	/* Readings sit under the name they belong to. They wrap between metrics when
	   the column is narrow, but never inside one — "µS/cm" and "26.3 °C" carry
	   break opportunities at the slash and the space that would otherwise split a
	   value across two lines. */
	.details {
		list-style: none;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		margin-top: var(--space-xs);
		column-gap: var(--space-md);
		row-gap: var(--space-xs);
	}
	/* Sized on the item, not the list: `.mirror li` in app.css sets a size
	   directly, and a directly-matching rule beats anything inherited from the
	   list — so setting it on .details did nothing. */
	.details li {
		display: flex;
		align-items: center;
		gap: 0.15em;
		white-space: nowrap;
		font-size: var(--card-content);
		font-weight: 400;
		color: var(--color-secondary);
	}
	.problems {
		list-style: none;
		padding: 0;
		margin-left: auto;
		display: flex;
		flex-direction: row;
		align-items: center;
		column-gap: var(--space-md);
	}
	.problems li {
		display: flex;
		align-items: center;
		gap: var(--space-sm);
		font-size: var(--card-heading);
		color: var(--color-red);
	}
</style>
