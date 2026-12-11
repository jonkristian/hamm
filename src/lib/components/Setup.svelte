<script lang="ts">
	// Shown on the mirror before Home Assistant is configured. Without it a fresh
	// install is just a black screen with no hint about where to go next.
	let { adminUrl }: { adminUrl: string | null } = $props();
</script>

<div class="setup">
	<p class="eyebrow">HAMM</p>
	<h1>Not connected to Home&nbsp;Assistant yet</h1>

	{#if adminUrl}
		<p class="lead">Open this on your phone to set it up:</p>
		<p class="url">{adminUrl}</p>
	{:else}
		<p class="lead">
			Open the control panel at <span class="url-inline">/admin</span> to set it up.
		</p>
	{/if}

	<p class="hint">or tap the screen to open the panel here</p>
</div>

<style>
	.setup {
		position: fixed;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: var(--space-md);
		padding: var(--space-xl);
		text-align: center;
		background: var(--background);
	}

	.eyebrow {
		margin: 0;
		color: var(--accent);
		font-size: var(--label-size);
		font-weight: var(--w-bold);
		letter-spacing: var(--label-tracking);
		text-transform: uppercase;
	}

	h1 {
		margin: 0;
		max-width: 18ch;
		color: var(--color-primary);
		font-size: var(--header-size-lg);
		font-weight: var(--w-light);
		line-height: 1.15;
	}

	.lead {
		margin: var(--space-lg) 0 0;
		color: var(--color-secondary);
		font-size: var(--text-size-md);
	}

	.url,
	.url-inline {
		color: var(--color-primary);
		font-weight: var(--w-bold);
	}

	.url {
		margin: 0;
		padding: var(--space-sm) var(--space-lg);
		border: 2px solid var(--color-underline);
		border-radius: 999px;
		font-size: var(--header-size-sm);
		/* Long IPs must not overflow a narrow portrait panel. */
		max-width: 100%;
		overflow-wrap: anywhere;
	}

	.hint {
		margin: var(--space-md) 0 0;
		color: var(--color-grey);
		font-size: var(--text-size-sm);
	}
</style>
