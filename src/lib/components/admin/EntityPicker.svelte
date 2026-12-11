<script lang="ts">
	import { getContext } from 'svelte';
	import { t } from '$lib/i18n/index.svelte';

	let {
		value = '',
		domain,
		onchange
	}: { value?: string; domain?: string; onchange: (v: string) => void } = $props();

	const getEntities = getContext<() => { entity_id: string; name: string }[]>('entities');

	// svelte-ignore state_referenced_locally
	let query = $state(value);
	// svelte-ignore state_referenced_locally
	let debounced = $state(value);
	let open = $state(false);
	let active = $state(-1);
	let timer: ReturnType<typeof setTimeout> | undefined;

	const all = $derived(getEntities?.() ?? []);

	const list = $derived.by(() => {
		const q = debounced.trim().toLowerCase();
		let pool = domain ? all.filter((e) => e.entity_id.startsWith(domain + '.')) : all;
		if (q) {
			pool = pool.filter(
				(e) => e.entity_id.toLowerCase().includes(q) || e.name.toLowerCase().includes(q)
			);
		}
		return pool.slice(0, 40);
	});

	function onInput(v: string) {
		query = v;
		open = true;
		active = -1;
		clearTimeout(timer);
		timer = setTimeout(() => (debounced = v), 120);
	}

	function pick(id: string) {
		query = id;
		debounced = id;
		open = false;
		commit(id, true);
	}

	/**
	 * Only report a value the caller doesn't already have. Blur fires on every
	 * pass through the field — tabbing over it, or clicking a suggestion (which
	 * blurs first, then picks) — and each of those used to write, so merely
	 * looking at a picker marked the layout dirty and re-saved it.
	 *
	 * `pick` passes a real entity id; a blur passes whatever was typed. Reject
	 * the latter unless it names an actual entity, so half-typed text like
	 * "sensor" can't be saved as an entity_id (it renders as a dead card).
	 */
	function commit(v: string, fromPick = false) {
		if (v === value) return;
		if (!fromPick && v !== '' && !all.some((e) => e.entity_id === v)) return;
		onchange(v);
	}

	function onKey(e: KeyboardEvent) {
		if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) open = true;
		if (e.key === 'ArrowDown') {
			active = Math.min(active + 1, list.length - 1);
			e.preventDefault();
		} else if (e.key === 'ArrowUp') {
			active = Math.max(active - 1, 0);
			e.preventDefault();
		} else if (e.key === 'Enter' && active >= 0 && list[active]) {
			pick(list[active].entity_id);
			e.preventDefault();
		} else if (e.key === 'Escape') {
			open = false;
		}
	}
</script>

<div class="picker">
	<input
		value={query}
		placeholder={t('entity id')}
		autocomplete="off"
		oninput={(e) => onInput(e.currentTarget.value)}
		onfocus={() => (open = true)}
		onblur={() => {
			// Delay so a click on a suggestion registers first.
			setTimeout(() => (open = false), 150);
			commit(query);
			// If what was typed didn't name an entity, commit ignored it — so
			// reflect the value that's actually in effect rather than dead text.
			if (query !== value && !all.some((e) => e.entity_id === query)) query = value;
		}}
		onkeydown={onKey}
	/>
	{#if open && list.length}
		<ul class="menu">
			{#each list as e, i (e.entity_id)}
				<li>
					<button type="button" class:active={i === active} onmousedown={() => pick(e.entity_id)}>
						<span class="id">{e.entity_id}</span>
						{#if e.name && e.name !== e.entity_id}<span class="name">{e.name}</span>{/if}
					</button>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.picker {
		position: relative;
	}
	input {
		width: 100%;
		background: var(--panel-input);
		color: var(--color-primary);
		border: 1px solid var(--panel-line);
		border-radius: 7px;
		padding: 0.45rem 0.55rem;
		font: inherit;
	}
	.menu {
		position: absolute;
		z-index: 20;
		top: calc(100% + 2px);
		left: 0;
		right: 0;
		margin: 0;
		padding: 0.25rem;
		list-style: none;
		max-height: 220px;
		overflow-y: auto;
		background: var(--panel-card);
		border: 1px solid var(--panel-line);
		border-radius: 8px;
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
	}
	.menu button {
		display: flex;
		flex-direction: column;
		gap: 0.05rem;
		width: 100%;
		text-align: left;
		background: none;
		border: none;
		color: var(--color-primary);
		font: inherit;
		padding: 0.35rem 0.5rem;
		border-radius: 6px;
		cursor: pointer;
	}
	.menu button:hover,
	.menu button.active {
		background: var(--panel-input);
	}
	.id {
		font-size: 0.85rem;
	}
	.name {
		font-size: 0.72rem;
		color: var(--color-secondary);
	}
</style>
