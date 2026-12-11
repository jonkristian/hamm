import { query } from '$app/server';
import { listGo2rtcStreams, type Go2rtcStream } from '$lib/server/go2rtc';

/**
 * Streams the panel can offer a Camera card.
 *
 * Degrades to an empty list rather than erroring: go2rtc is optional, and an
 * unreachable one shouldn't take the whole settings page down with it.
 */
export const getGo2rtcStreams = query(async (): Promise<Go2rtcStream[]> => {
	try {
		return await listGo2rtcStreams();
	} catch (e) {
		console.warn('[go2rtc] could not list streams —', e instanceof Error ? e.message : e);
		return [];
	}
});
