<script lang="ts">
	import Icon from '@iconify/svelte';
	import { browser } from '$app/environment';
	import type { AdminSettings } from '$lib/types';
	import Toggle from './Toggle.svelte';
	import { i18n, t } from '$lib/i18n/index.svelte';

	let {
		settings,
		onsave,
		commandBaseUrl = null,
		commandNames = []
	}: {
		settings: AdminSettings;
		onsave: (patch: Record<string, unknown>) => Promise<void>;
		commandBaseUrl?: string | null;
		commandNames?: string[];
	} = $props();

	// Editable copies seeded from settings.
	// svelte-ignore state_referenced_locally
	let haUrl = $state(settings.haUrl);
	// svelte-ignore state_referenced_locally
	let haPort = $state(settings.haPort);
	// svelte-ignore state_referenced_locally
	let haTls = $state(settings.haTls);
	// svelte-ignore state_referenced_locally
	let haToken = $state(settings.haToken);
	let showToken = $state(false);
	// svelte-ignore state_referenced_locally
	let go2rtcUrl = $state(settings.go2rtcUrl);
	// svelte-ignore state_referenced_locally
	let locale = $state(settings.locale);
	// svelte-ignore state_referenced_locally
	let theme = $state<Record<string, string>>({ ...settings.theme });
	// svelte-ignore state_referenced_locally
	let commandToken = $state(settings.commandToken);
	let showCommandToken = $state(false);
	let copied = $state('');

	// The address to build the webhook URLs from: the LAN address the server sees,
	// or the address this panel was opened at as a fallback.
	const cmdBase = $derived(commandBaseUrl ?? (browser ? window.location.origin : ''));
	const commandUrls = $derived(
		commandNames.map((name) => ({ name, url: `${cmdBase}/api/command/${name}` }))
	);

	async function copyUrl(url: string) {
		try {
			await navigator.clipboard.writeText(url);
			copied = url;
			setTimeout(() => (copied = copied === url ? '' : copied), 1200);
		} catch {
			/* clipboard blocked — the text is still selectable */
		}
	}

	let saving = $state(false);
	let saved = $state(false);
	let error = $state('');

	// Design-token color controls (defaults mirror app.css). Only stored in
	// `theme` once touched, so untouched tokens keep the built-in values.
	const swatches = [
		{ key: '--color-primary', label: 'Text', fallback: '#f2efe9' },
		{ key: '--color-secondary', label: 'Secondary', fallback: '#a8a299' },
		{ key: '--accent', label: 'Accent', fallback: '#ecc35c' },
		{ key: '--background', label: 'Background', fallback: '#000000' }
	];

	function setToken(key: string, value: string) {
		theme = { ...theme, [key]: value };
	}

	function resetTheme() {
		theme = {};
	}

	async function save() {
		saving = true;
		saved = false;
		error = '';
		try {
			await onsave({ haUrl, haPort, haTls, haToken, go2rtcUrl, locale, theme, commandToken });
			saved = true;
		} catch (e) {
			// Never fail silently: a save that quietly does nothing reads as "it
			// didn't save my token" with no clue why.
			error = e instanceof Error ? e.message : t('Could not save settings.');
		} finally {
			saving = false;
		}
	}
</script>

<div class="settings">
	<section>
		<h3>{t('Home Assistant')}</h3>
		<div class="grid">
			<label>
				<span class="field-label">{t('Host / URL')}</span>
				<input bind:value={haUrl} placeholder="homeassistant.local" />
			</label>
			<label>
				<span class="field-label">{t('Port')}</span>
				<input type="number" bind:value={haPort} />
			</label>
			<div class="field">
				<label class="field-label" for="ha-token">{t('Token')}</label>
				<div class="token">
					<input
						id="ha-token"
						type={showToken ? 'text' : 'password'}
						bind:value={haToken}
						placeholder={t('Long-lived access token')}
					/>
					{#if haToken}
						<button
							type="button"
							class="reveal"
							aria-label={t(showToken ? 'Hide token' : 'Show token')}
							title={t(showToken ? 'Hide token' : 'Show token')}
							onclick={() => (showToken = !showToken)}
						>
							<Icon
								icon={showToken ? 'mdi:eye-off-outline' : 'mdi:eye-outline'}
								width="16"
								height="16"
							/>
						</button>
					{/if}
				</div>
			</div>
			<div class="check">
				<span class="field-label">{t('Security')}</span>
				<div class="check-row">
					<Toggle checked={haTls} onchange={(v) => (haTls = v)} />
					<span>{t('Use TLS (https/wss)')}</span>
				</div>
			</div>
		</div>
	</section>

	<section>
		<h3>{t('Cameras')}</h3>
		<label>
			<span class="field-label">{t('go2rtc URL (optional)')}</span>
			<input bind:value={go2rtcUrl} placeholder={t('http://frigate.local:5000/api/go2rtc')} />
		</label>
		<p class="hint">
			{t(
				'Lets Camera cards use a substream instead of the full-resolution stream. Leave blank to go through Home Assistant. Frigate proxies go2rtc at'
			)}
			<code>/api/go2rtc</code>.
		</p>
	</section>

	<section>
		<h3>{t('Display')}</h3>
		<label class="narrow">
			<span class="field-label">{t('Language')}</span>
			<select bind:value={locale} onchange={() => i18n.setLocale(locale)}>
				<option value="en">English</option>
				<option value="nb">Norsk</option>
			</select>
		</label>

		<div class="swatch-head">
			<span class="field-label">{t("Colors — tune for your mirror's contrast")}</span>
			<button class="link" onclick={resetTheme}>{t('Reset to defaults')}</button>
		</div>
		<div class="swatches">
			{#each swatches as s (s.key)}
				<label class="swatch">
					<input
						type="color"
						value={theme[s.key] ?? s.fallback}
						oninput={(e) => setToken(s.key, e.currentTarget.value)}
					/>
					<span>{t(s.label)}</span>
				</label>
			{/each}
		</div>
	</section>

	<section>
		<h3>{t('Commands')}</h3>
		<p class="hint">
			{t('Call these URLs to control the mirror from a Home Assistant automation.')}
		</p>
		<div class="cmd-list">
			{#each commandUrls as c (c.name)}
				<div class="cmd">
					<code>{c.url}</code>
					<button
						type="button"
						class="reveal"
						aria-label={t('Copy URL')}
						title={t('Copy URL')}
						onclick={() => copyUrl(c.url)}
					>
						<Icon
							icon={copied === c.url ? 'mdi:check' : 'mdi:content-copy'}
							width="15"
							height="15"
						/>
					</button>
				</div>
			{/each}
		</div>
		<div class="field">
			<label class="field-label" for="command-token">{t('Secret (optional)')}</label>
			<div class="token">
				<input
					id="command-token"
					type={showCommandToken ? 'text' : 'password'}
					bind:value={commandToken}
					placeholder={t('Leave blank to allow any LAN device')}
				/>
				{#if commandToken}
					<button
						type="button"
						class="reveal"
						aria-label={t(showCommandToken ? 'Hide secret' : 'Show secret')}
						title={t(showCommandToken ? 'Hide secret' : 'Show secret')}
						onclick={() => (showCommandToken = !showCommandToken)}
					>
						<Icon
							icon={showCommandToken ? 'mdi:eye-off-outline' : 'mdi:eye-outline'}
							width="16"
							height="16"
						/>
					</button>
				{/if}
			</div>
			<p class="hint">
				{t('Send it as an')}
				<code>X-HAMM-Token</code>
				{t('header or')}
				<code>?token=</code>
			</p>
		</div>
	</section>

	<div class="save-bar">
		<button class="btn primary" onclick={save} disabled={saving}>
			{t(saving ? 'Saving…' : 'Save settings')}
		</button>
		{#if saved}<span class="ok">{t('Saved ✓')}</span>{/if}
		{#if error}<span class="err">{error}</span>{/if}
	</div>
</div>

<style>
	.settings {
		display: flex;
		flex-direction: column;
		gap: 1.5rem;
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 0.75rem;
	}
	/* Subsection, so it has to read as one step below the panel's `h2`. */
	h3 {
		font-size: 0.9rem;
		font-weight: 600;
		color: var(--color-primary);
	}
	.hint {
		font-size: 0.78rem;
		line-height: 1.5;
		color: var(--color-secondary);
		max-width: 62ch;
	}
	.hint code {
		font-family: ui-monospace, monospace;
		font-size: 0.95em;
		color: var(--color-primary);
	}
	.grid {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
	.narrow {
		max-width: 240px;
	}
	.field-label {
		display: block;
		font-size: 0.72rem;
		letter-spacing: 0.08em;
		text-transform: uppercase;
		color: var(--color-secondary);
		margin-bottom: 0.3rem;
	}
	input,
	select {
		width: 100%;
		background: var(--panel-input);
		color: var(--color-primary);
		border: 1px solid var(--panel-line);
		border-radius: 8px;
		padding: 0.55rem 0.65rem;
		font: inherit;
	}
	/* Label-over-control like every other cell, so the toggle lines up with the
	   input beside it. Centering the whole cell instead would ride high — the
	   cell includes the label, and the input does not. */
	.check {
		display: flex;
		flex-direction: column;
	}
	.check-row {
		display: flex;
		flex: 1;
		align-items: center;
		gap: 0.5rem;
	}
	.token {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.cmd-list {
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
	}
	.cmd {
		display: flex;
		align-items: center;
		gap: 0.35rem;
	}
	.cmd code {
		flex: 1;
		min-width: 0;
		overflow-x: auto;
		white-space: nowrap;
		padding: 0.45rem 0.6rem;
		background: var(--panel-input);
		border: 1px solid var(--panel-line);
		border-radius: 8px;
		font-size: 0.8rem;
		color: var(--color-primary);
	}
	.token input {
		/* min-width:0 or the input refuses to shrink below its intrinsic size and
		   pushes the button out of the cell. */
		flex: 1;
		min-width: 0;
	}
	.reveal {
		display: grid;
		place-items: center;
		flex: none;
		width: 36px;
		height: 36px;
		border: 1px solid var(--panel-line);
		border-radius: 8px;
		background: var(--panel-input);
		color: var(--color-secondary);
		cursor: pointer;
		transition: color 0.15s;
	}
	.reveal:hover {
		color: var(--color-primary);
	}
	.swatch-head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
	}
	.swatches {
		display: flex;
		flex-wrap: wrap;
		gap: 1rem;
	}
	.swatch {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.8rem;
		color: var(--color-secondary);
	}
	.swatch input {
		width: 48px;
		height: 48px;
		padding: 2px;
		background: none;
		border: 1px solid var(--panel-line);
		border-radius: 10px;
		cursor: pointer;
	}
	/* The browser paints the value as a square block inside our rounded box, so
	   round it too — 8px keeps it concentric with the 10px border at 2px inset.
	   Both vendors ship their own pseudo-element; neither honours the other's. */
	.swatch input::-webkit-color-swatch-wrapper {
		padding: 0;
	}
	.swatch input::-webkit-color-swatch {
		border: none;
		border-radius: 8px;
	}
	.swatch input::-moz-color-swatch {
		border: none;
		border-radius: 8px;
	}
	.link {
		background: none;
		border: none;
		color: var(--accent);
		cursor: pointer;
		font: inherit;
		font-size: 0.8rem;
	}
	.save-bar {
		display: flex;
		align-items: center;
		gap: 1rem;
	}
	.btn.primary {
		background: var(--accent);
		color: #000;
		border: 1px solid var(--accent);
		border-radius: 8px;
		padding: 0.6rem 1.2rem;
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.btn:disabled {
		opacity: 0.5;
	}
	.ok {
		color: var(--color-green);
		font-size: 0.9rem;
	}
	.err {
		color: var(--color-red);
		font-size: 0.9rem;
	}
	@media (max-width: 520px) {
		.grid {
			grid-template-columns: 1fr;
		}
	}
</style>
