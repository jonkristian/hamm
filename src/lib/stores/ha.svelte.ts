import { browser } from '$app/environment';
import type { EntityState, HaStatus } from '$lib/types';

/**
 * Live Home Assistant state on the client. Connects to the server's SSE stream
 * (`/api/ha/stream`), keeps a reactive map of entity states and the connection
 * status, and exposes lookups for card components.
 *
 * Import the shared singleton (`ha`) and read `ha.status` / `ha.get(id)` in
 * components — both are reactive.
 */
class HaState {
	private entities = $state<Record<string, EntityState>>({});
	status = $state<HaStatus>('connecting');
	/** True once the first snapshot has arrived. */
	ready = $state(false);

	private source: EventSource | null = null;

	connect() {
		if (!browser || this.source) return;

		const source = new EventSource('/api/ha/stream');
		this.source = source;

		source.addEventListener('status', (e) => {
			this.status = (JSON.parse(e.data).status as HaStatus) ?? this.status;
		});

		source.addEventListener('snapshot', (e) => {
			const list = JSON.parse(e.data) as EntityState[];
			const next: Record<string, EntityState> = {};
			for (const entity of list) next[entity.entity_id] = entity;
			this.entities = next;
			this.ready = true;
		});

		source.addEventListener('state', (e) => {
			const entity = JSON.parse(e.data) as EntityState;
			this.entities[entity.entity_id] = entity;
		});

		// EventSource reconnects on its own; nothing to do on error.
	}

	disconnect() {
		this.source?.close();
		this.source = null;
	}

	/** Current state for an entity, or undefined if unknown. */
	get(entityId: string | undefined): EntityState | undefined {
		return entityId ? this.entities[entityId] : undefined;
	}
}

export const ha = new HaState();

// During dev, Vite re-evaluates this module on HMR and creates a fresh `ha`, but
// the previous instance's EventSource stays open unless we close it. Over a long
// editing session those leaked `/api/ha/stream` connections pile up and, with
// HTTP/1.1's ~6-connections-per-host cap, eventually starve every new request —
// the panel/admin reload then hangs on "connecting". Closing on dispose keeps it
// to one. (Same guard as config.svelte.ts.)
if (import.meta.hot) {
	import.meta.hot.dispose(() => ha.disconnect());
}
