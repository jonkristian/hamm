import type { RequestHandler } from './$types';
import { appEvents, type ConfigChange } from '$lib/server/events';

const HEARTBEAT_MS = 25_000;

/**
 * SSE stream of config changes. The mirror listens and re-fetches cards /
 * settings when something is edited in the panel — the live preview.
 */
export const GET: RequestHandler = () => {
	let onConfig: (change: ConfigChange) => void;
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

			send('ready', { ok: true });
			onConfig = (change) => send('config', change);
			appEvents.on('config', onConfig);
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
