<script lang="ts" module>
	import { addAPIProvider } from '@iconify/svelte';

	// Resolve icons against our own server instead of api.iconify.design. A mirror
	// on a shelf may have no route to the internet, and Iconify's default is three
	// public hosts — so every icon was one WAN round-trip away from not rendering.
	// An empty resource makes the request same-origin and relative, which keeps it
	// correct from the kiosk's localhost and from the panel's LAN address alike.
	addAPIProvider('', { resources: [''], path: '/api/icons/' });
</script>

<script lang="ts">
	import '../app.css';
	import '@fontsource/hanken-grotesk/300.css';
	import '@fontsource/hanken-grotesk/400.css';
	import '@fontsource/hanken-grotesk/500.css';
	import '@fontsource/hanken-grotesk/600.css';
	import '@fontsource/hanken-grotesk/700.css';

	import { onMount } from 'svelte';
	import { ha } from '$lib/stores/ha.svelte';
	import { config } from '$lib/stores/config.svelte';
	import { i18n } from '$lib/i18n/index.svelte';
	import { setDayjsLocale } from '$lib/time';
	import favicon from '$lib/assets/favicon.svg';
	import type { LayoutData } from './$types';
	import type { Snippet } from 'svelte';

	let { children, data }: { children: Snippet; data: LayoutData } = $props();

	// Seed the live config from SSR, then keep it current over SSE.
	$effect(() => config.setSettings(data.settings));

	onMount(() => {
		ha.connect();
		config.connect();
		return () => {
			ha.disconnect();
			config.disconnect();
		};
	});

	$effect(() => {
		const settings = config.settings;
		i18n.setLocale(settings.locale);
		void setDayjsLocale(settings.locale);
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<title>HAMM</title>
</svelte:head>

{@render children()}
