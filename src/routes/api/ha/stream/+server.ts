import type { RequestHandler } from './$types';
import { getHaClient, type HassEntity, type HaStatus } from '$lib/server/ha';
import { getReferencedEntityIds } from '$lib/server/config';
import { appEvents } from '$lib/server/events';

const HEARTBEAT_MS = 25_000;

/**
 * Server-Sent Events stream of Home Assistant state for the mirror.
 * Emits `status`, `snapshot` (on connect / reconnect) and `state` events,
 * filtered to only the entities the cards actually reference.
 */
export const GET: RequestHandler = () => {
	const client = getHaClient();
	// Which entities this stream forwards. Recomputed whenever the panel edits
	// the config: a connection outlives any number of edits (the heartbeat keeps
	// it open indefinitely), so a set captured once at connect time goes stale the
	// moment a card's entity changes — and every update for the new entity is
	// silently dropped until the mirror is reloaded by hand.
	let wanted = getReferencedEntityIds();
	const keep = (e: HassEntity) => wanted.size === 0 || wanted.has(e.entity_id);

	let onStatus: (s: HaStatus) => void;
	let onState: (e: HassEntity) => void;
	let onReady: (states: HassEntity[]) => void;
	let onConfig: () => void;
	let heartbeat: ReturnType<typeof setInterval>;
	let closed = false;

	const stream = new ReadableStream({
		start(controller) {
			const enc = new TextEncoder();
			const send = (event: string, data: unknown) => {
				if (closed) return;
				try {
					controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
				} catch {
					cleanup();
				}
			};

			// Initial state for a freshly connected client.
			send('status', { status: client.status });
			send('snapshot', client.getStates().filter(keep));

			onStatus = (status) => send('status', { status });
			onState = (entity) => keep(entity) && send('state', entity);
			onReady = (states) => send('snapshot', states.filter(keep));
			// Re-read the filter, then re-send a snapshot so a newly referenced
			// entity paints immediately instead of waiting for its next change.
			onConfig = () => {
				wanted = getReferencedEntityIds();
				send('snapshot', client.getStates().filter(keep));
			};

			client.on('status', onStatus);
			client.on('state', onState);
			client.on('ready', onReady);
			appEvents.on('config', onConfig);

			// Keep intermediaries from closing an idle connection.
			heartbeat = setInterval(() => send('ping', Date.now()), HEARTBEAT_MS);
		},
		cancel() {
			cleanup();
		}
	});

	function cleanup() {
		if (closed) return;
		closed = true;
		clearInterval(heartbeat);
		client.off('status', onStatus);
		client.off('state', onState);
		client.off('ready', onReady);
		appEvents.off('config', onConfig);
	}

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache',
			connection: 'keep-alive'
		}
	});
};
