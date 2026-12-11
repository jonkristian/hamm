import type { RequestHandler } from './$types';
import { attachWebrtcStream, stopWebrtc } from '$lib/server/webrtc';

/**
 * Signaling goes quiet once a call is up, so without traffic of our own an idle
 * stream is indistinguishable from a dead one — and anything between us and the
 * browser is free to reap it. That costs us the disconnect notification we rely
 * on to free the session.
 */
const HEARTBEAT_MS = 25_000;

/**
 * SSE stream carrying HA's WebRTC signaling (answer + ICE candidates) back to
 * the browser for a session started via the `startWebrtcOffer` remote command.
 */
export const GET: RequestHandler = ({ params }) => {
	const id = params.id;
	let heartbeat: ReturnType<typeof setInterval> | undefined;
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

			if (!attachWebrtcStream(id, (e) => send('signal', e))) {
				send('signal', { type: 'error', message: 'unknown session' });
				return;
			}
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
		stopWebrtc(id);
	}

	return new Response(stream, {
		headers: {
			'content-type': 'text/event-stream',
			'cache-control': 'no-cache',
			connection: 'keep-alive'
		}
	});
};
