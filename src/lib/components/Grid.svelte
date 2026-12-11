<script lang="ts">
	import type { GroupView } from '$lib/types';
	import CardHost from './CardHost.svelte';

	let { groups }: { groups: GroupView[] } = $props();

	const gap = {
		sm: 'var(--space-sm)',
		md: 'var(--space-md)',
		lg: 'var(--space-lg)',
		xl: 'var(--space-xl)'
	};
	const justify = {
		start: 'flex-start',
		center: 'center',
		end: 'flex-end',
		between: 'space-between',
		around: 'space-around'
	};
	const align = { start: 'flex-start', center: 'center', end: 'flex-end', stretch: 'stretch' };
</script>

<div class="stage">
	{#each groups as group (group.id)}
		<div
			class="row"
			class:grow={group.grow}
			style:justify-content={justify[group.justify]}
			style:align-items={align[group.align]}
			style:gap={gap[group.gap]}
			style:flex-wrap={group.wrap ? 'wrap' : 'nowrap'}
		>
			{#each group.columns as column (column.id)}
				{@const cards = column.cards.filter((c) => c.enabled)}
				<div
					class="column"
					style:align-items={align[column.align]}
					style:gap={gap[column.gap]}
					style:--card-gap={gap[column.gap]}
					style:flex={column.width
						? `${column.grow ? 1 : 0} 1 ${column.width}%`
						: column.grow
							? '1 1 0'
							: '0 1 auto'}
				>
					{#each cards as card (card.id)}
						<CardHost {card} />
					{/each}
				</div>
			{/each}
		</div>
	{/each}
</div>

<style>
	.stage {
		display: flex;
		flex-direction: column;
		height: 100cqh;
		padding: var(--edge);
		gap: var(--cards-gap);
	}
	.row {
		display: flex;
		flex-direction: row;
		animation: rise 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
	}
	.row:nth-child(1) {
		animation-delay: 0.05s;
	}
	.row:nth-child(2) {
		animation-delay: 0.13s;
	}
	.row:nth-child(3) {
		animation-delay: 0.21s;
	}
	.row:nth-child(4) {
		animation-delay: 0.29s;
	}
	.row:nth-child(n + 5) {
		animation-delay: 0.37s;
	}
	.row.grow {
		flex: 1 1 auto;
	}
	.column {
		display: flex;
		flex-direction: column;
		/* Let a fill column shrink to its even share instead of hugging content,
		   so same-count rows split identically and their gutters line up. */
		min-width: 0;
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			animation: none;
		}
	}
</style>
