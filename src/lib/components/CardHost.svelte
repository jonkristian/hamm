<script lang="ts">
	import type { CardItem, CardView } from '$lib/types';
	import { ha } from '$lib/stores/ha.svelte';
	import type { EntityState } from '$lib/types';

	import DateTime from './cards/DateTime.svelte';
	import Weather from './cards/Weather.svelte';
	import Calendar from './cards/Calendar.svelte';
	import Entities from './cards/Entities.svelte';
	import Person from './cards/Person.svelte';
	import Plants from './cards/Plants.svelte';
	import Entur from './cards/Entur.svelte';
	import Camera from './cards/Camera.svelte';

	let { card }: { card: CardView } = $props();

	const registry: Record<string, typeof DateTime> = {
		DateTime,
		Weather,
		Calendar,
		Entities,
		Person,
		Plants,
		Entur,
		Camera
	};

	const Component = $derived(registry[card.component]);

	/** Merge a config object with an entity's live state (state wins). */
	function withState(base: Record<string, unknown>, state: EntityState | undefined): CardItem {
		return state
			? {
					...base,
					state: state.state,
					attributes: state.attributes,
					last_changed: state.last_changed,
					last_updated: state.last_updated
				}
			: { attributes: {}, ...base };
	}

	// The config merged with live state — reactive, so cards update as state streams in.
	const item = $derived.by<CardItem>(() => {
		const cfg = card.config;
		const base: CardItem = { ...cfg, component: card.component };

		const out: CardItem =
			typeof cfg.entity_id === 'string'
				? withState(base, ha.get(cfg.entity_id))
				: { attributes: {}, ...base };

		if (Array.isArray(cfg.entities)) {
			out.entities = (cfg.entities as Record<string, unknown>[]).map((e) =>
				withState(e, ha.get(typeof e.entity_id === 'string' ? e.entity_id : undefined))
			);
		}

		return out;
	});
</script>

{#if Component}
	<Component {item} />
{:else}
	<div class="unknown">Unknown card: {card.component}</div>
{/if}

<style>
	.unknown {
		padding: var(--space-sm) var(--space-md);
		border: 1px dashed var(--color-red);
		border-radius: 8px;
		color: var(--color-red);
		font-size: var(--text-size-sm);
	}
</style>
