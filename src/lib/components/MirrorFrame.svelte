<script lang="ts">
	import Grid from './Grid.svelte';
	import Setup from './Setup.svelte';
	import ConnectionStatus from './ConnectionStatus.svelte';
	import { ha } from '$lib/stores/ha.svelte';
	import { goto } from '$app/navigation';
	import type { GroupView } from '$lib/types';

	let {
		groups,
		theme = {},
		preview = false,
		adminUrl = null
	}: {
		groups: GroupView[];
		theme?: Record<string, string>;
		preview?: boolean;
		adminUrl?: string | null;
	} = $props();

	const needsSetup = $derived(!preview && ha.status === 'unconfigured');
	const themeStyle = $derived(
		Object.entries(theme)
			.map(([k, v]) => `${k.startsWith('--') ? k : `--${k}`}:${v}`)
			.join(';')
	);
	// Tap-to-open the panel — but never from the preview, and never when nested.
	function openPanel() {
		if (preview) return;
		if (window.self !== window.top) return;
		void goto('/admin');
	}
</script>

<svelte:window onclick={openPanel} />

<div class="mirror-frame" class:preview style={themeStyle}>
	<div class="mirror">
		{#if needsSetup}
			<Setup {adminUrl} />
		{:else}
			<Grid {groups} />
		{/if}
		<ConnectionStatus />
	</div>
</div>

<style>
	.mirror-frame {
		container-type: size;
		container-name: mirror;
		width: 1080px;
		height: 1920px;
	}
	/* In the admin preview the frame has a rounded border, so give the content a
	   bit more breathing room than the near-zero gutter used on the real glass. */
	.mirror-frame.preview {
		--edge: clamp(1.25rem, 3cqw, 2.5rem);
	}
</style>
