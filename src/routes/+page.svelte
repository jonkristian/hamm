<script lang="ts">
	import MirrorFrame from '$lib/components/MirrorFrame.svelte';
	import { config } from '$lib/stores/config.svelte';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	// Seed from SSR; the store then live-updates from the config SSE.
	$effect(() => config.setGroups(data.groups));
	$effect(() => config.setLayoutId(data.preview ?? data.activeLayoutId ?? null));
	$effect(() => config.setFollowActive(!data.preview));
</script>

<div class="fill">
	<MirrorFrame groups={config.groups} theme={config.settings.theme} adminUrl={data.adminUrl} />
</div>

<style>
	.fill {
		width: 100vw;
		height: 100vh;
	}
	.fill :global(.mirror-frame) {
		width: 100%;
		height: 100%;
	}
</style>
