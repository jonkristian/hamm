import { getSettings } from '../config';
import { HaClient, type HaConnectionConfig } from './client';
import { normalizeHassUrl } from './url';

export type { HaStatus, HassEntity } from './client';

/** The HA REST base URL and token, for server-side REST calls (e.g. calendars). */
export function getHaRest(): { base: string; token: string } {
	const s = getSettings();
	return { base: normalizeHassUrl(s.haUrl, s.haPort, s.haTls), token: s.haToken };
}

// Reuse a single client across Vite dev HMR reloads so we don't leak connections.
const KEY = Symbol.for('hamm.ha.client');
const store = globalThis as unknown as { [KEY]?: HaClient };

function configFromSettings(): HaConnectionConfig {
	const s = getSettings();
	return { url: s.haUrl, port: s.haPort, tls: s.haTls, token: s.haToken };
}

/** Get (and lazily start) the shared Home Assistant client. */
export function getHaClient(): HaClient {
	if (!store[KEY]) {
		const client = new HaClient(configFromSettings());
		store[KEY] = client;
		client.start();
	}
	return store[KEY]!;
}

/** Re-read settings and reconnect — call after the settings panel saves. */
export function restartHaClient(): HaClient {
	const client = getHaClient();
	client.reconfigure(configFromSettings());
	return client;
}
