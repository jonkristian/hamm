import { EventEmitter } from 'node:events';
import WsWebSocket from 'ws';
import {
	createConnection,
	createLongLivedTokenAuth,
	subscribeEntities,
	ERR_INVALID_AUTH,
	type Connection,
	type HassEntities,
	type HassEntity as LibHassEntity,
	type UnsubscribeFunc
} from 'home-assistant-js-websocket';

import type { HaStatus } from '$lib/types';
import { normalizeHassUrl } from './url';

// home-assistant-js-websocket calls the global `WebSocket`. Node 22+ has one
// built in, but polyfill from `ws` for older Node versions (e.g. on the Pi).
if (typeof globalThis.WebSocket === 'undefined') {
	(globalThis as unknown as { WebSocket: unknown }).WebSocket = WsWebSocket;
}

export type { HaStatus };

export interface HaConnectionConfig {
	url: string;
	port: number;
	tls: boolean;
	token: string;
}

export type HassEntity = LibHassEntity;

const RECONNECT_MIN = 1_000;
const RECONNECT_MAX = 30_000;

/**
 * Server-side Home Assistant client, wrapping the official
 * `home-assistant-js-websocket` library. The library owns authentication,
 * post-connect reconnection, and efficient entity-state diffing; this class
 * adds initial-connect retries (HA may be down when the mirror boots), a simple
 * status signal, and per-entity change events for the SSE stream.
 *
 * Events:
 *   'status' (status: HaStatus)
 *   'ready'  (states: HassEntity[])   full snapshot after (re)connect
 *   'state'  (entity: HassEntity)     a single entity changed
 */
export class HaClient extends EventEmitter {
	private config: HaConnectionConfig;
	private connection: Connection | null = null;
	private unsubscribe: UnsubscribeFunc | null = null;
	private states = new Map<string, HassEntity>();
	private _status: HaStatus = 'idle';
	private hasSnapshot = false;

	private stopped = false;
	private backoff = RECONNECT_MIN;
	private retryTimer: NodeJS.Timeout | null = null;

	constructor(config: HaConnectionConfig) {
		super();
		this.config = config;
	}

	get status(): HaStatus {
		return this._status;
	}

	getStates(): HassEntity[] {
		return [...this.states.values()];
	}

	/**
	 * The first full entity snapshot. `getStates()` is a synchronous view of
	 * whatever has arrived so far, which is empty until HA's websocket delivers
	 * its first batch — so a caller that renders the list once (the panel's entity
	 * pickers) would render nothing and never retry.
	 *
	 * Only waits while a snapshot is actually plausible: if HA is unconfigured or
	 * rejected the token, none is coming and the panel must not hang for it.
	 */
	waitForStates(timeoutMs = 5_000): Promise<HassEntity[]> {
		if (this.hasSnapshot || this._status === 'unconfigured' || this._status === 'auth_failed') {
			return Promise.resolve(this.getStates());
		}
		return new Promise((resolve) => {
			const finish = () => {
				clearTimeout(timer);
				this.off('ready', finish);
				this.off('status', onStatus);
				resolve(this.getStates());
			};
			const onStatus = (status: HaStatus) => {
				if (status === 'unconfigured' || status === 'auth_failed') finish();
			};
			const timer = setTimeout(finish, timeoutMs);
			this.on('ready', finish);
			this.on('status', onStatus);
		});
	}

	/**
	 * Begin a WebRTC offer/answer exchange for a camera. Returns an unsubscribe
	 * handle; `onMessage` receives the HA signaling events (session, answer,
	 * candidate, error).
	 */
	async webrtcOffer(
		entityId: string,
		offer: string,
		onMessage: (msg: Record<string, unknown>) => void
	): Promise<UnsubscribeFunc | null> {
		if (!this.connection) return null;
		return this.connection.subscribeMessage<Record<string, unknown>>(onMessage, {
			type: 'camera/webrtc/offer',
			entity_id: entityId,
			offer
		});
	}

	/** ICE server configuration HA recommends for a camera's WebRTC connection. */
	async webrtcClientConfig(entityId: string): Promise<unknown> {
		if (!this.connection) return null;
		return this.connection.sendMessagePromise({
			type: 'camera/webrtc/get_client_config',
			entity_id: entityId
		});
	}

	/** Forward a browser ICE candidate to Home Assistant for a WebRTC session. */
	async webrtcCandidate(entityId: string, sessionId: string, candidate: unknown): Promise<void> {
		if (!this.connection) return;
		await this.connection.sendMessagePromise({
			type: 'camera/webrtc/candidate',
			entity_id: entityId,
			session_id: sessionId,
			candidate
		});
	}

	private setStatus(status: HaStatus) {
		if (this._status === status) return;
		this._status = status;
		this.emit('status', status);
	}

	private get hassUrl(): string {
		return normalizeHassUrl(this.config.url, this.config.port, this.config.tls);
	}

	start() {
		this.stopped = false;
		if (!this.config.token || !this.config.url) {
			this.setStatus('unconfigured');
			return;
		}
		this.setStatus('connecting');
		void this.tryConnect();
	}

	stop() {
		this.stopped = true;
		if (this.retryTimer) clearTimeout(this.retryTimer);
		this.retryTimer = null;
		this.unsubscribe?.();
		this.unsubscribe = null;
		this.connection?.close();
		this.connection = null;
		this.hasSnapshot = false;
		this.states.clear();
		this.setStatus('idle');
	}

	/** Swap connection details (e.g. after the settings panel saves) and reconnect. */
	reconfigure(config: HaConnectionConfig) {
		this.config = config;
		this.stop();
		this.start();
	}

	private async tryConnect() {
		if (this.stopped) return;
		try {
			const auth = createLongLivedTokenAuth(this.hassUrl, this.config.token);
			const connection = await createConnection({ auth });
			this.onConnected(connection);
		} catch (err) {
			if (err === ERR_INVALID_AUTH) {
				// A bad token won't fix itself by retrying.
				this.setStatus('auth_failed');
				this.stopped = true;
				return;
			}
			// HA unreachable (not up yet, network blip) — retry with backoff.
			this.setStatus('reconnecting');
			this.scheduleRetry();
		}
	}

	private scheduleRetry() {
		if (this.stopped || this.retryTimer) return;
		const delay = this.backoff;
		this.backoff = Math.min(this.backoff * 2, RECONNECT_MAX);
		this.retryTimer = setTimeout(() => {
			this.retryTimer = null;
			void this.tryConnect();
		}, delay);
	}

	private onConnected(connection: Connection) {
		this.backoff = RECONNECT_MIN;
		this.connection = connection;

		// After the initial connect the library handles reconnection itself.
		connection.addEventListener('ready', () => this.setStatus('connected'));
		connection.addEventListener('disconnected', () => {
			// Forget the snapshot so the next batch of entities is emitted as
			// 'ready' rather than as individual changes. Per-entity events can only
			// add or overwrite, so an entity deleted while we were away would
			// otherwise sit on the mirror at its last known values forever.
			this.hasSnapshot = false;
			this.setStatus('reconnecting');
		});

		this.unsubscribe = subscribeEntities(connection, (entities) => this.onEntities(entities));
		this.setStatus('connected');
	}

	private onEntities(entities: HassEntities) {
		const changed: HassEntity[] = [];
		for (const id in entities) {
			// The library reuses object references for unchanged entities, so a
			// reference mismatch means this entity actually changed.
			if (this.states.get(id) !== entities[id]) changed.push(entities[id]);
		}
		this.states = new Map(Object.entries(entities));

		if (!this.hasSnapshot) {
			this.hasSnapshot = true;
			this.emit('ready', this.getStates());
		} else {
			for (const entity of changed) this.emit('state', entity);
		}
	}
}
