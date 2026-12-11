import { getSettings } from './config';

/**
 * go2rtc talks WebRTC directly, and much better than the trip through Home
 * Assistant does: an offer to HA's Frigate integration takes ~5s to answer,
 * where go2rtc answers the same offer in ~9ms. It also lets a card ask for a
 * stream *by name*, which HA can't — its camera entity is hard-mapped to one
 * go2rtc stream (the full-resolution one), so a 640x360 substream sitting right
 * there is unreachable through it.
 *
 * This module only lists what's available. The actual signaling runs from the
 * browser (see Camera.svelte): it's a plain websocket to the same host, and
 * proxying it through here would add a hop for nothing.
 */

export interface Go2rtcStream {
	name: string;
	/** True while something is actually producing frames for it. */
	live: boolean;
}

/** Trailing-slash-free base, or '' when unset. */
function getGo2rtcBase(): string {
	return getSettings().go2rtcUrl.trim().replace(/\/+$/, '');
}

/**
 * Stream names go2rtc knows about.
 *
 * Deliberately returns names only. The raw payload embeds each producer's
 * source URL, and for RTSP cameras that URL contains the camera's password —
 * there is no reason to hand those to a browser.
 */
export async function listGo2rtcStreams(): Promise<Go2rtcStream[]> {
	const base = getGo2rtcBase();
	if (!base) return [];

	const res = await fetch(`${base}/api/streams`, { signal: AbortSignal.timeout(5_000) });
	if (!res.ok) throw new Error(`go2rtc returned ${res.status}`);

	const body = (await res.json()) as Record<string, { producers?: unknown[] }>;
	return Object.entries(body)
		.map(([name, info]) => ({ name, live: Boolean(info?.producers?.length) }))
		.sort((a, b) => a.name.localeCompare(b.name));
}
