<script lang="ts">
	import { cardScale } from '$lib/types';
	import type { CardItem } from '$lib/types';
	import PlantItem from './PlantItem.svelte';

	let { item }: { item: CardItem } = $props();

	const plants = $derived(Array.isArray(item.entities) ? item.entities : []);
</script>

<div class="card plants" style:--card-scale={cardScale(item.size)}>
	{#each plants as plant, i (plant.entity_id ?? i)}
		<PlantItem item={plant} displayBrightness={item.display_brightness === true} />
	{/each}
</div>

<style>
	.plants {
		display: flex;
		flex-direction: column;
		gap: var(--space-sm);
	}
</style>
