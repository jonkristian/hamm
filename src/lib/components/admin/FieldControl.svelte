<script lang="ts">
	import { getContext } from 'svelte';
	import type { Field } from '$lib/cardSchemas';
	import Toggle from './Toggle.svelte';
	import EntityPicker from './EntityPicker.svelte';
	import { t } from '$lib/i18n/index.svelte';

	/** Supplied by the panel; absent (and so empty) when go2rtc isn't configured. */
	const getStreams = getContext<() => { name: string; live: boolean }[]>('go2rtcStreams');

	let {
		field,
		config,
		onchange
	}: {
		field: Field;
		config: Record<string, unknown>;
		onchange: () => void;
	} = $props();

	function set(value: unknown) {
		if (value === '' || value === undefined) delete config[field.key];
		else config[field.key] = value;
		onchange();
	}
</script>

<label class="field" class:inline={field.type === 'boolean'}>
	<span class="lbl">{t(field.label)}</span>

	{#if field.type === 'boolean'}
		<Toggle checked={config[field.key] === true} onchange={(v) => set(v)} />
	{:else if field.type === 'number'}
		<input
			type="number"
			min={field.min}
			max={field.max}
			value={(config[field.key] as number) ?? ''}
			onchange={(e) =>
				set(e.currentTarget.value === '' ? undefined : Number(e.currentTarget.value))}
		/>
	{:else if field.type === 'color'}
		<input
			type="color"
			value={(config[field.key] as string) ?? '#00d2d5'}
			oninput={(e) => set(e.currentTarget.value)}
		/>
	{:else if field.type === 'select'}
		<select
			value={(config[field.key] as string) ?? ''}
			onchange={(e) => set(e.currentTarget.value)}
		>
			{#each field.options as opt (opt.value)}<option value={opt.value}>{t(opt.label)}</option
				>{/each}
		</select>
	{:else if field.type === 'entity'}
		<EntityPicker
			value={(config[field.key] as string) ?? ''}
			domain={field.domain}
			onchange={(v) => set(v)}
		/>
	{:else if field.type === 'stream'}
		{@const streams = getStreams?.() ?? []}
		<select
			value={(config[field.key] as string) ?? ''}
			onchange={(e) => set(e.currentTarget.value)}
		>
			<option value="">{t('Via Home Assistant (default)')}</option>
			{#each streams as s (s.name)}
				<option value={s.name}>{s.name}{s.live ? '' : t(' — idle')}</option>
			{/each}
		</select>
		{#if !streams.length}
			<span class="note">{t('Set a go2rtc URL in Settings to choose a stream.')}</span>
		{:else if field.hint}
			<span class="note">{t(field.hint)}</span>
		{/if}
	{:else}
		<input
			value={(config[field.key] as string) ?? ''}
			placeholder={field.type === 'icon'
				? 'mdi:home'
				: field.type === 'text'
					? field.placeholder
						? t(field.placeholder)
						: ''
					: ''}
			onchange={(e) => set(e.currentTarget.value)}
		/>
	{/if}
</label>

<style>
	.field {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
	}
	.field.inline {
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
	}
	.lbl {
		font-size: 0.7rem;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--color-secondary);
	}
	.note {
		font-size: 0.68rem;
		line-height: 1.35;
		color: var(--color-secondary);
	}
	input,
	select {
		background: var(--panel-input);
		color: var(--color-primary);
		border: 1px solid var(--panel-line);
		border-radius: 7px;
		padding: 0.45rem 0.55rem;
		font: inherit;
		width: 100%;
	}
	input[type='color'] {
		height: 38px;
		padding: 2px;
		cursor: pointer;
	}
	/* See SettingsForm: the native swatch is square unless told otherwise. */
	input[type='color']::-webkit-color-swatch-wrapper {
		padding: 0;
	}
	input[type='color']::-webkit-color-swatch {
		border: none;
		border-radius: 5px;
	}
	input[type='color']::-moz-color-swatch {
		border: none;
		border-radius: 5px;
	}
</style>
