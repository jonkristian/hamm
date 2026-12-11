<script lang="ts">
	import Icon from '@iconify/svelte';
	import { cardScale } from '$lib/types';
	import type { CardItem } from '$lib/types';
	import { t } from '$lib/i18n/index.svelte';
	import { icon } from '$lib/icons';

	let { item }: { item: CardItem } = $props();

	const attrs = $derived(item.attributes ?? {});
	const name = $derived(item.title ?? attrs.friendly_name ?? t('missing_name'));
	const state = $derived(item.state ? (t(item.state) ?? item.state) : t('not_home'));
</script>

<div class="card personcard" style:--card-scale={cardScale(item.size)}>
	<Icon height={32} icon={icon(item.icon ?? attrs.icon)} />
	<span class="name">{name}</span>
	<span class="state">{state}</span>
</div>

<style>
	.personcard {
		display: flex;
		flex-direction: row;
		/* Icon hugs the name (they're one unit); the state gets a bit more room. */
		column-gap: var(--space-sm);
		/* Baseline so the smaller state text sits on the name's baseline rather
		   than floating at its mid-height. */
		align-items: baseline;
		font-size: var(--card-heading);
	}
	.name {
		font-weight: var(--w-medium);
	}
	.state {
		margin-left: var(--space-sm);
		color: var(--color-secondary);
		font-size: var(--card-content);
	}
	.personcard :global(svg) {
		color: var(--color-secondary);
		/* Icons have no text baseline; keep it centred against the line. */
		align-self: center;
	}
</style>
