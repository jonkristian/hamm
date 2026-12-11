import { getHaClient } from './ha';
import type { UnsubscribeFunc } from 'home-assistant-js-websocket';

export interface SignalEvent {
	type: string;
	[key: string]: unknown;
}

interface Session {
	entityId: string;
	haSessionId?: string;
	/** HA signaling events buffered until the browser's SSE attaches. */
	queue: SignalEvent[];
	emit: ((event: SignalEvent) => void) | null;
	/** Browser ICE candidates buffered until HA's session id is known. */
	pendingCandidates: unknown[];
	unsub: UnsubscribeFunc | null;
	/** Dropped if the browser's SSE never arrives to claim this session. */
	orphanTimer: ReturnType<typeof setTimeout> | null;
}

/**
 * A session is normally closed when its SSE disconnects. But the offer and the
 * SSE are two separate requests, so a browser that goes away in between (a
 * reload, a closed panel) leaves one behind holding an HA subscription forever.
 * On a mirror that runs for weeks, those add up.
 */
const ORPHAN_TIMEOUT_MS = 30_000;

// Survive dev HMR.
const KEY = Symbol.for('hamm.webrtc.sessions');
const store = globalThis as unknown as { [KEY]?: Map<string, Session> };
const sessions: Map<string, Session> = (store[KEY] ??= new Map());

/** ICE server config HA recommends for this camera (STUN/TURN). */
export async function getWebrtcConfig(entityId: string): Promise<unknown> {
	return getHaClient().webrtcClientConfig(entityId);
}

/** Start a camera WebRTC offer with HA; returns our session id. */
export async function startWebrtc(entityId: string, offer: string): Promise<string> {
	const id = crypto.randomUUID();
	const session: Session = {
		entityId,
		queue: [],
		emit: null,
		pendingCandidates: [],
		unsub: null,
		orphanTimer: setTimeout(() => stopWebrtc(id), ORPHAN_TIMEOUT_MS)
	};
	sessions.set(id, session);

	try {
		session.unsub = await getHaClient().webrtcOffer(entityId, offer, (msg) => {
			const event = msg as SignalEvent;
			if (event.type === 'error') {
				console.error('[webrtc] HA error for', entityId, event);
			}
			if (event.type === 'session' && typeof event.session_id === 'string') {
				session.haSessionId = event.session_id;
				// Flush candidates the browser sent before we had the HA session id.
				const pending = session.pendingCandidates;
				session.pendingCandidates = [];
				for (const c of pending) void forward(session, c);
			}
			if (session.emit) session.emit(event);
			else session.queue.push(event);
		});
	} catch (e) {
		// Not `sessions.delete` — that would leave the orphan timer armed.
		stopWebrtc(id);
		const detail =
			e && typeof e === 'object'
				? ((e as { message?: string; error?: { message?: string }; code?: string }).message ??
					(e as { error?: { message?: string } }).error?.message ??
					(e as { code?: string }).code ??
					JSON.stringify(e))
				: String(e);
		console.error('[webrtc] offer failed for', entityId, '-', detail, e);
		throw new Error(detail);
	}

	return id;
}

/** Attach the SSE emitter; drains any buffered events. */
export function attachWebrtcStream(id: string, emit: (event: SignalEvent) => void): boolean {
	const session = sessions.get(id);
	if (!session) return false;
	// Claimed — its lifetime is the SSE's from here on.
	if (session.orphanTimer) {
		clearTimeout(session.orphanTimer);
		session.orphanTimer = null;
	}
	session.emit = emit;
	const queued = session.queue;
	session.queue = [];
	for (const event of queued) emit(event);
	return true;
}

export async function addWebrtcCandidate(id: string, candidate: unknown): Promise<void> {
	const session = sessions.get(id);
	if (!session) return;
	if (session.haSessionId) await forward(session, candidate);
	else session.pendingCandidates.push(candidate);
}

async function forward(session: Session, candidate: unknown): Promise<void> {
	if (!session.haSessionId) return;
	try {
		await getHaClient().webrtcCandidate(session.entityId, session.haSessionId, candidate);
	} catch {
		/* ignore — the session may have ended */
	}
}

export function stopWebrtc(id: string): void {
	const session = sessions.get(id);
	if (!session) return;
	if (session.orphanTimer) clearTimeout(session.orphanTimer);
	try {
		session.unsub?.();
	} catch {
		/* ignore */
	}
	sessions.delete(id);
}
