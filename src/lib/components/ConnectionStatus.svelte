<script lang="ts">
	import { ha } from '$lib/stores/ha.svelte';
	import type { HaStatus } from '$lib/types';

	const labels: Record<HaStatus, string> = {
		idle: 'Idle',
		connecting: 'Connecting…',
		connected: 'Connected',
		reconnecting: 'Reconnecting…',
		auth_failed: 'Auth failed',
		unconfigured: 'Not configured'
	};
</script>

{#if ha.status !== 'connected'}
	<div class="status status--{ha.status}">
		<span class="dot"></span>
		{labels[ha.status]}
	</div>
{/if}

<style>
	.status {
		position: fixed;
		bottom: var(--space-md);
		right: var(--space-md);
		display: inline-flex;
		align-items: center;
		gap: var(--space-sm);
		padding: var(--space-xs) var(--space-md);
		border-radius: 999px;
		background: rgba(0, 0, 0, 0.6);
		color: var(--color-secondary);
		/* Renders in both contexts, so it can't hardcode either scale: the mirror
		   raises this token to display size, the panel takes the pill default. */
		font-size: var(--status-size, 0.78rem);
		z-index: 100;
	}

	.dot {
		width: 0.6em;
		height: 0.6em;
		border-radius: 50%;
		background: var(--color-yellow);
	}

	.status--auth_failed .dot,
	.status--unconfigured .dot {
		background: var(--color-red);
	}
</style>
