<script lang="ts">
	import { onMount, setContext } from 'svelte';
	import { t } from '$lib/i18n/index.svelte';
	import { resolve } from '$app/paths';
	import Icon from '@iconify/svelte';
	import icon from '$lib/assets/favicon.svg';
	import GroupEditor from '$lib/components/admin/GroupEditor.svelte';
	import SettingsForm from '$lib/components/admin/SettingsForm.svelte';
	import MirrorFrame from '$lib/components/MirrorFrame.svelte';
	import ConnectionStatus from '$lib/components/ConnectionStatus.svelte';
	import { createLayoutDnd, setLayoutDnd } from '$lib/components/admin/layoutDnd.svelte';
	import { createLayoutDraft, setLayoutDraft } from '$lib/layoutDraft/index.svelte';
	import * as layout from '$lib/remote/layout.remote';
	import { saveSettings as saveSettingsCmd } from '$lib/remote/settings.remote';
	import { getEntities } from '$lib/remote/ha.remote';
	import { getGo2rtcStreams } from '$lib/remote/go2rtc.remote';
	import type { PageData } from './$types';

	let { data }: { data: PageData } = $props();

	/** The layout being edited. Loads go through `.refresh()`: the query is never
	 *  rendered directly, so nothing keeps it active, and a plain read would hand
	 *  back whatever it cached first. */
	const draft = createLayoutDraft(
		{
			async load(id) {
				const q = layout.getGroups(id);
				await q.refresh();
				return q.current ?? [];
			},
			save: (layoutId, rows) => layout.saveLayout({ layoutId, rows })
		},
		// svelte-ignore state_referenced_locally
		{ layoutId: data.editingId, rows: data.groups }
	);
	setLayoutDraft(draft);
	const dnd = createLayoutDnd(draft);
	setLayoutDnd(dnd);

	// svelte-ignore state_referenced_locally
	let layouts = $state(data.layouts);
	// svelte-ignore state_referenced_locally
	let activeId = $state(data.activeId);
	// svelte-ignore state_referenced_locally
	let settings = $state(data.settings);
	let importMsg = $state('');
	let importInput = $state<HTMLInputElement | null>(null);
	let exportOpen = $state(false);

	/** The editor column shows one or the other; the cogwheel swaps between them.
	    With no token stored there's nothing to connect to and nothing to preview,
	    so a first run opens on settings rather than an empty layout editor. */
	// svelte-ignore state_referenced_locally
	let view = $state<'layout' | 'settings'>(data.settings.haToken ? 'layout' : 'settings');

	// The preview renders the mirror at its real portrait resolution and then
	// scales the whole frame down to fit the column. Rendering at the true size
	// is the point: the mirror's type is fluid (vw + clamp), so a smaller iframe
	// viewport would compute different sizes and mislead — things would look
	// cramped here that aren't on the glass. Fixed reference, visual scale only.
	const PREVIEW_W = 1080;
	const PREVIEW_H = 1920;
	let frameWidth = $state(0);
	const previewScale = $derived(frameWidth ? frameWidth / PREVIEW_W : 0);

	// Entity list for the pickers — a remote query, resolved reactively.
	const entitiesQuery = getEntities();
	setContext('entities', () => entitiesQuery.current ?? []);

	// Start that fetch now, not when a picker first opens. The pickers only read
	// `current` from inside a `$derived`, which Svelte evaluates lazily — so the
	// request for every entity (a couple of hundred KB) didn't leave the browser
	// until the dropdown appeared, and it opened empty while we waited.
	//
	// This has to be a subscription, not a bare `void entitiesQuery.current` — the
	// query starts loading when something tracks it, so an untracked read fetches
	// nothing at all.
	$effect(() => void entitiesQuery.current);

	// go2rtc's stream list, for the Camera card's stream picker. Same lazy-query
	// caveat as above, so it gets the same nudge.
	const streamsQuery = getGo2rtcStreams();
	setContext('go2rtcStreams', () => streamsQuery.current ?? []);
	$effect(() => void streamsQuery.current);

	async function syncLayouts() {
		await layout.getLayouts().refresh();
		layouts = layout.getLayouts().current ?? layouts;
	}

	// ── Unsaved edits ──
	// Leaving a layout with unsaved edits asks first: save them, drop them, or
	// stay. Never one of the first two without asking.
	let unsavedDialog = $state<HTMLDialogElement | null>(null);
	let answerUnsaved: ((choice: string) => void) | null = null;
	const editingName = $derived(layouts.find((l) => l.id === draft.layoutId)?.name ?? '');

	/** Undefined when nothing is unsaved; null when the user would rather stay. */
	async function askUnsaved(): Promise<'save' | 'discard' | null | undefined> {
		if (!draft.dirty || !unsavedDialog) return undefined;
		unsavedDialog.returnValue = '';
		unsavedDialog.showModal();
		const choice = await new Promise<string>((resolve) => (answerUnsaved = resolve));
		return choice === 'save' || choice === 'discard' ? choice : null;
	}

	// ── Layouts ──
	async function addLayout() {
		const unsaved = await askUnsaved();
		if (unsaved === null) return;
		// Save before creating, so a failed save leaves no stray empty layout behind.
		if (unsaved === 'save' && !(await save())) return;
		const l = await layout.createLayout({ name: 'New layout' });
		await syncLayouts();
		await draft.open(l.id, { unsaved: 'discard' });
	}

	async function renameLayout(id: string, name: string) {
		await layout.renameLayout({ id, name });
		await syncLayouts();
	}

	// ── Inline rename (double-click a tab) ──
	let renamingId = $state<string | null>(null);
	let renameValue = $state('');
	function startRename(l: { id: string; name: string }) {
		renamingId = l.id;
		renameValue = l.name;
	}
	function commitRename() {
		if (!renamingId) return;
		const name = renameValue.trim();
		const current = layouts.find((x) => x.id === renamingId)?.name;
		if (name && name !== current) void renameLayout(renamingId, name);
		renamingId = null;
	}
	function autofocus(node: HTMLInputElement) {
		node.focus();
		node.select();
	}

	async function removeLayout(id: string) {
		// No unsaved-guard: deleting the layout discards its edits by definition,
		// and the confirm below already warns.
		if (!confirm(t('Delete this layout and everything in it?'))) return;
		await layout.deleteLayout(id);
		await syncLayouts();
		if (draft.layoutId === id) await draft.open(layouts[0]?.id ?? null, { unsaved: 'discard' });
	}

	/** If saving the old draft fails, we stay, with the error showing. */
	async function switchEditing(id: string) {
		const unsaved = await askUnsaved();
		if (unsaved !== null) await draft.open(id, { unsaved });
	}

	async function makeActive(id: string) {
		// Starring which layout the mirror shows doesn't touch the current draft,
		// so there's nothing to guard or save here.
		await layout.setActiveLayout(id);
		activeId = id;
	}

	/** True from the click until the save and its floor are both done. */
	let saving = $state(false);
	async function save(): Promise<boolean> {
		if (saving) return false;
		saving = true;
		try {
			// A local save finishes in a few ms, so without a floor the "Saving…"
			// state would flash for a frame or two. Hold it a beat so it reads as a
			// deliberate action rather than a glitch.
			const [ok] = await Promise.all([
				draft.save(),
				new Promise((resolve) => setTimeout(resolve, 450))
			]);
			return ok;
		} finally {
			saving = false;
		}
	}
	const dirty = $derived(draft.dirty);

	onMount(() => {
		function onBeforeUnload(e: BeforeUnloadEvent) {
			if (draft.dirty) {
				e.preventDefault();
				e.returnValue = '';
			}
		}
		function onKeydown(e: KeyboardEvent) {
			if ((e.ctrlKey || e.metaKey) && e.key === 's') {
				e.preventDefault();
				if (draft.dirty) void save();
			}
		}
		window.addEventListener('beforeunload', onBeforeUnload);
		window.addEventListener('keydown', onKeydown);
		return () => {
			window.removeEventListener('beforeunload', onBeforeUnload);
			window.removeEventListener('keydown', onKeydown);
		};
	});

	async function saveSettings(patch: Record<string, unknown>) {
		settings = await saveSettingsCmd(patch);
	}

	/** No id exports every layout; an id exports just that one. */
	async function runExport(layoutId?: string) {
		exportOpen = false;
		const doc = await layout.exportConfig(layoutId);
		const name = layoutId ? layouts.find((l) => l.id === layoutId)?.name : undefined;
		const slug = name
			? name
					.toLowerCase()
					.replace(/[^a-z0-9]+/g, '-')
					.replace(/^-|-$/g, '')
			: '';
		const blob = new Blob([JSON.stringify(doc, null, 2)], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = slug ? `hamm-${slug}.json` : 'hamm-layouts.json';
		a.click();
		URL.revokeObjectURL(url);
	}

	async function runImport(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		// Clear it straight away, so picking the same file again after a failed
		// attempt still fires a change event.
		input.value = '';
		if (!file) return;

		importMsg = '';
		let parsed: unknown;
		try {
			parsed = JSON.parse(await file.text());
		} catch {
			importMsg = t('Not valid JSON');
			return;
		}
		try {
			// Import adds layouts rather than overwriting, so there's nothing to
			// confirm — nothing you already had is at stake.
			const { layouts: created, cards } = await layout.importConfig(
				parsed as Record<string, unknown>
			);
			await syncLayouts();
			importMsg =
				created.length === 1
					? t('Imported {{name}} — {{n}} cards', { name: created[0].name, n: cards })
					: t('Imported {{count}} layouts — {{n}} cards', { count: created.length, n: cards });
			// Open what was just brought in, rather than leaving it filed away
			// somewhere the user has to go find.
			if (created[0]) await switchEditing(created[0].id);
		} catch (e) {
			importMsg = e instanceof Error ? e.message : t('Import failed');
		}
	}
</script>

<svelte:head><title>HAMM · Control</title></svelte:head>

<div class="panel">
	<div class="editor">
		<div class="editor-head">
			<header class="topbar">
				<div class="brand">
					<img class="brand-icon" src={icon} alt="" height="46" />
					<div class="brand-text">
						<div class="brand-line">
							<h1>HAMM</h1>
							<button
								class="cog"
								class:active={view === 'settings'}
								aria-pressed={view === 'settings'}
								aria-label={t('Settings')}
								title={t('Settings')}
								onclick={() => (view = view === 'settings' ? 'layout' : 'settings')}
							>
								<Icon icon="mdi:cog-outline" width="20" height="20" />
							</button>
						</div>
						<p class="sub">{t('Home Assistant Magic Mirror')}</p>
					</div>
				</div>
				<a class="view-link" href={resolve('/')} target="_blank" rel="noreferrer"
					>{t('Open mirror')} ↗</a
				>
			</header>

			{#if view !== 'settings'}
				<section class="layout-bar">
					<div class="tabs">
						{#each layouts as l (l.id)}
							<div class="tab" class:editing={l.id === draft.layoutId}>
								{#if renamingId === l.id}
									<input
										class="rename"
										bind:value={renameValue}
										use:autofocus
										onblur={commitRename}
										onkeydown={(e) => {
											if (e.key === 'Enter') e.currentTarget.blur();
											else if (e.key === 'Escape') renamingId = null;
										}}
									/>
								{:else}
									<button
										class="pick"
										title={t('Double-click to rename')}
										onclick={() => {
											if (l.id !== draft.layoutId) switchEditing(l.id);
										}}
										ondblclick={() => startRename(l)}
									>
										{l.name}
									</button>
								{/if}
								<button
									class="star"
									class:on={l.id === activeId}
									title={l.id === activeId ? t('Shown on mirror') : t('Show on mirror')}
									onclick={() => makeActive(l.id)}
								>
									★
								</button>
							</div>
						{/each}
					</div>
					<div class="layout-actions">
						<button
							class="icon-btn"
							title={t('New layout')}
							aria-label={t('New layout')}
							onclick={addLayout}
						>
							<Icon icon="mdi:plus" width="20" height="20" />
						</button>
						{#if draft.layoutId}
							<button
								class="icon-btn danger"
								title={t('Delete layout')}
								aria-label={t('Delete layout')}
								onclick={() => removeLayout(draft.layoutId as string)}
								disabled={layouts.length <= 1}
							>
								<Icon icon="mdi:trash-can-outline" width="18" height="18" />
							</button>
						{/if}
					</div>
				</section>

				<div class="layout-head">
					<h2>{t('Layout')}</h2>
					<div class="io">
						{#if draft.error}<span class="err"
								>{t('Save failed — your changes are kept. Try again.')}</span
							>{/if}
						<button class="btn ghost" onclick={() => draft.discard()} disabled={!dirty || saving}
							>{t('Discard')}</button
						>
						<button class="btn primary save" onclick={save} disabled={!dirty || saving}>
							{saving ? t('Saving…') : t('Save')}
						</button>
						<button class="btn primary" onclick={() => draft.addRow()}>{t('+ Add row')}</button>
					</div>
				</div>
			{/if}
		</div>

		{#if view === 'settings'}
			<section class="block">
				<div class="block-head">
					<div class="head-back">
						<button
							class="icon-btn"
							aria-label={t('Back to layout')}
							title={t('Back to layout')}
							onclick={() => (view = 'layout')}
						>
							<Icon icon="mdi:arrow-left" width="20" height="20" />
						</button>
						<h2>{t('Settings')}</h2>
					</div>
				</div>
				<SettingsForm
					{settings}
					onsave={saveSettings}
					commandBaseUrl={data.commandBaseUrl}
					commandNames={data.commandNames}
				/>
			</section>

			<section class="block">
				<div class="block-head">
					<h2>{t('Import / Export')}</h2>
					<div class="io">
						<div class="export">
							<button
								class="btn ghost"
								aria-expanded={exportOpen}
								onclick={() => (exportOpen = !exportOpen)}>{t('Export…')}</button
							>
							{#if exportOpen}
								<div class="export-menu">
									<button class="export-item" onclick={() => runExport()}>
										{t('All layouts')}
									</button>
									{#each layouts as l (l.id)}
										<button class="export-item" onclick={() => runExport(l.id)}>{l.name}</button>
									{/each}
								</div>
							{/if}
						</div>
						<button class="btn ghost" onclick={() => importInput?.click()}>{t('Import…')}</button>
						<input
							bind:this={importInput}
							type="file"
							accept="application/json,.json"
							onchange={runImport}
							hidden
						/>
					</div>
				</div>
				{#if importMsg}
					<p class="msg">{importMsg}</p>
				{/if}
			</section>
		{:else}
			<div class="groups">
				{#each draft.rows as row, i (row.id)}
					<GroupEditor bind:row={draft.rows[i]} components={data.components} />
				{/each}
				{#if draft.rows.length === 0}
					<p class="empty">{t('No rows yet — add one to get started.')}</p>
				{/if}
			</div>
		{/if}
	</div>

	<aside class="preview">
		<div class="frame" bind:clientWidth={frameWidth}>
			<div
				class="scaler"
				style="width: {PREVIEW_W}px; height: {PREVIEW_H}px; transform: scale({previewScale}); transform-origin: top left;"
			>
				<MirrorFrame groups={draft.rows} theme={settings.theme} preview />
			</div>
		</div>
	</aside>

	<dialog
		bind:this={unsavedDialog}
		class="ask"
		onclose={() => answerUnsaved?.(unsavedDialog?.returnValue ?? '')}
	>
		<form method="dialog">
			<h3>{t('Unsaved changes')}</h3>
			<p>{t('Save your changes to {{name}} before leaving it?', { name: editingName })}</p>
			<div class="ask-actions">
				<button class="btn" value="">{t('Cancel')}</button>
				<button class="btn" value="discard">{t("Don't save")}</button>
				<button class="btn primary" value="save">{t('Save')}</button>
			</div>
		</form>
	</dialog>

	<ConnectionStatus />
</div>

<style>
	.panel {
		display: grid;
		grid-template-columns: minmax(0, 1fr) clamp(500px, 54vw, 980px);
		height: 100vh;
		overflow: hidden;
		background: var(--panel-bg);
		color: var(--color-primary);
		font-size: 0.72rem;
	}
	.editor {
		overflow-y: auto;
		padding: 0 1.35rem 1.15rem;
		display: flex;
		flex-direction: column;
		gap: 0;
	}
	/* The header, layout tabs and the Layout action row stay pinned while the
	   rows scroll beneath. Solid panel background so scrolled content hides under
	   it; its own padding provides the top space and the gap to the list. */
	.editor-head {
		position: sticky;
		top: 0;
		z-index: 5;
		background: var(--panel-bg);
		display: flex;
		flex-direction: column;
		gap: 1.1rem;
		padding: 1.15rem 0 0.9rem;
	}
	.block + .block {
		margin-top: 1.15rem;
	}
	.topbar {
		display: flex;
		justify-content: space-between;
		align-items: flex-start;
	}
	.brand {
		display: flex;
		align-items: center;
		gap: 0.7rem;
	}
	.brand-text {
		display: flex;
		flex-direction: column;
	}
	.brand-line {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.brand-icon {
		display: block;
		height: 46px;
		width: auto;
	}
	.topbar h1 {
		font-size: 1.4rem;
		font-weight: 700;
		letter-spacing: 0;
	}
	.cog {
		display: grid;
		place-items: center;
		width: 30px;
		height: 30px;
		border: none;
		border-radius: 8px;
		background: none;
		color: var(--color-secondary);
		cursor: pointer;
		transition: color 0.15s;
	}
	.cog:hover {
		color: var(--color-primary);
	}
	.cog.active {
		color: var(--accent);
	}
	.sub {
		color: var(--color-secondary);
		font-size: 0.85rem;
	}
	.view-link {
		color: var(--accent);
		text-decoration: none;
		font-size: 0.9rem;
	}
	.layout-bar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.75rem;
	}
	.layout-actions {
		display: flex;
		gap: 0.4rem;
		flex: none;
	}
	/* Back arrow sits against the heading it returns from, so the two read as one
	   unit rather than a control marooned on the opposite edge. */
	.head-back {
		display: flex;
		align-items: center;
		gap: var(--space-xs);
	}
	.head-back .icon-btn {
		/* Pull the glyph out to the block's left edge, past its own padding, so
		   the heading text stays on the same gutter as every other block. */
		margin-left: -6px;
	}
	.icon-btn {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border: none;
		background: none;
		color: var(--color-secondary);
		cursor: pointer;
		transition: color 0.15s;
	}
	.icon-btn:hover:not(:disabled) {
		color: var(--color-primary);
	}
	.icon-btn.danger:hover:not(:disabled) {
		color: var(--color-red);
	}
	.icon-btn:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}
	.tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
	}
	.tab {
		display: flex;
		align-items: stretch;
		border: 1px solid var(--panel-line);
		border-radius: 8px;
		overflow: hidden;
		background: var(--panel-input);
	}
	.tab.editing {
		border-color: var(--accent);
	}
	.tab .pick {
		border: none;
		background: none;
		color: var(--color-primary);
		font: inherit;
		padding: 0.4rem 0.7rem;
		cursor: pointer;
	}
	.tab.editing .pick {
		color: var(--accent);
		font-weight: 600;
	}
	.tab .star {
		border: none;
		border-left: 1px solid var(--panel-line);
		background: none;
		color: var(--color-secondary);
		font: inherit;
		padding: 0.4rem 0.55rem;
		cursor: pointer;
	}
	.tab .star.on {
		color: var(--accent);
	}
	.tab .rename {
		border: none;
		background: none;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		padding: 0.4rem 0.7rem;
		width: 8rem;
		outline: none;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
	}
	.block-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	.layout-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
	}
	/* Slightly smaller than the default .btn so the Layout action row doesn't
	   tower over the tabs above it. */
	.layout-head .btn {
		padding: 0.4rem 0.75rem;
	}
	/* Section heading — the top level inside the editor column. Child components
	   size their own `h3` below this; see SettingsForm. */
	h2 {
		font-size: 1.25rem;
		font-weight: 600;
		letter-spacing: -0.01em;
	}
	.groups {
		display: flex;
		flex-direction: column;
		gap: 1.1rem;
		--dnd-gap: 1.1rem;
		min-height: 2rem;
	}
	.empty {
		color: var(--color-secondary);
		font-size: 0.9rem;
	}
	.btn {
		border: 1px solid var(--panel-line);
		background: var(--panel-input);
		color: var(--color-primary);
		border-radius: 8px;
		padding: 0.5rem 0.95rem;
		font: inherit;
		cursor: pointer;
		text-decoration: none;
		display: inline-block;
	}
	.btn.primary {
		background: var(--accent);
		color: #000;
		border-color: var(--accent);
		font-weight: 600;
	}
	/* Fixed width + centred text so the label swapping "Save" → "Saving…" doesn't
	   resize the button or shove its neighbours. */
	.btn.save {
		min-width: 5rem;
		text-align: center;
	}
	.ask {
		margin: auto;
		max-width: 26rem;
		padding: 1.1rem 1.25rem;
		border: 1px solid var(--panel-line);
		border-radius: 12px;
		background: var(--panel-card);
		color: var(--color-primary);
	}
	.ask::backdrop {
		background: rgb(0 0 0 / 0.55);
	}
	.ask h3 {
		margin: 0 0 0.4rem;
		font-size: 1rem;
		font-weight: 600;
	}
	.ask p {
		margin: 0;
		color: var(--color-secondary);
		font-size: 0.9rem;
	}
	.ask-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		margin-top: 1.1rem;
	}
	.btn:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.io {
		display: flex;
		gap: 0.6rem;
		align-items: center;
	}
	.msg {
		color: var(--color-green);
		font-size: 0.85rem;
	}
	.err {
		color: var(--color-red);
		font-size: 0.85rem;
	}
	.export {
		position: relative;
	}
	/* Anchored to the button rather than inline, so opening it doesn't push the
	   Import button around. */
	.export-menu {
		position: absolute;
		right: 0;
		z-index: 20;
		min-width: 11rem;
		margin-top: 0.25rem;
		padding: 0.25rem;
		display: flex;
		flex-direction: column;
		background: var(--panel-input);
		border: 1px solid var(--panel-line);
		border-radius: 8px;
	}
	.export-item {
		text-align: left;
		padding: 0.4rem 0.5rem;
		border: none;
		border-radius: 6px;
		background: none;
		color: var(--color-primary);
		font-size: 0.85rem;
		cursor: pointer;
	}
	.export-item:hover {
		background: var(--panel-line);
	}
	/* Separates "All layouts" from the individual ones below it. */
	.export-item:first-child {
		border-bottom: 1px solid var(--panel-line);
		border-radius: 6px 6px 0 0;
		margin-bottom: 0.15rem;
	}
	.preview {
		border-left: 1px solid var(--panel-line);
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 0.6rem;
		background: #000;
		overflow: hidden;
	}
	.frame {
		flex: 1;
		min-height: 0;
		aspect-ratio: 9 / 16;
		margin-inline: auto;
		max-width: 100%;
		border-radius: 16px;
		overflow: hidden;
		border: 1px solid var(--panel-line);
	}
	/* The scaler is a fixed 1080×1920 (see PREVIEW_W/H) and shrunk to fit by the
	   inline transform. The frame is 9:16, so its height tracks its width and the
	   scaled mirror lands exactly inside — origin top-left keeps it registered. */
	.frame :global(.mirror-frame) {
		width: 100%;
		height: 100%;
	}
	@media (max-width: 900px) {
		.panel {
			grid-template-columns: 1fr;
			overflow-y: auto;
		}
		.preview {
			display: none;
		}
	}
</style>
