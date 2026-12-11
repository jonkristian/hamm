import { query } from '$app/server';
import { getHaClient, getHaRest } from '$lib/server/ha';
import type { ForecastEntry } from '$lib/types';

/**
 * Entity list for the panel's entity pickers: id + friendly name, sorted.
 *
 * Waits for HA's first snapshot rather than reading whatever has landed: the
 * pickers render this once, so serving an empty list right after a (re)connect
 * leaves them permanently empty for that page load.
 */
export const getEntities = query(async () =>
	(await getHaClient().waitForStates())
		.map((s) => ({
			entity_id: s.entity_id,
			name: (s.attributes?.friendly_name as string | undefined) ?? s.entity_id
		}))
		.sort((a, b) => a.entity_id.localeCompare(b.entity_id))
);

interface CalendarRequest {
	entityId: string;
	days: number;
}

const calendarKey = ({ entityId, days }: CalendarRequest) => `${entityId}|${days}`;

/** Only the shape we need to bound the range; the rest passes through untouched. */
interface CalendarApiEvent {
	start?: { dateTime?: string; date?: string };
}

/** One calendar's events from HA's REST API. Degrades to [] on any error. */
async function fetchEvents({ entityId, days }: CalendarRequest): Promise<unknown[]> {
	if (!entityId) return [];
	const { base, token } = getHaRest();
	if (!token) return [];

	const start = new Date();
	const end = new Date(start.getTime() + Math.max(1, days) * 24 * 60 * 60 * 1000);
	const q = `?start=${encodeURIComponent(start.toISOString())}&end=${encodeURIComponent(end.toISOString())}`;

	try {
		const res = await fetch(`${base}/api/calendars/${encodeURIComponent(entityId)}${q}`, {
			headers: { authorization: `Bearer ${token}` }
		});
		if (!res.ok) return [];
		const events = (await res.json()) as CalendarApiEvent[];

		// Not every integration honours the range it was handed — Radarr returns
		// its whole upcoming slate whatever start/end say, which is how a "4 days
		// ahead" card ends up showing a film two months out. Enforce the window
		// here rather than trusting the answer.
		//
		// The lower bound is the start of today, not the current moment: an all-day
		// event carries a bare date, which reads as midnight and would otherwise
		// drop out of its own day by lunchtime.
		const from = new Date(start);
		from.setHours(0, 0, 0, 0);
		return events.filter((e) => {
			const at = e?.start?.dateTime ?? e?.start?.date;
			if (!at) return true;
			const t = new Date(at).getTime();
			return Number.isNaN(t) || (t >= from.getTime() && t < end.getTime());
		});
	} catch {
		return [];
	}
}

/**
 * Proxy Home Assistant's REST calendar API.
 *
 * Batched: a calendar card asks for all of its entities in one go, so those
 * become a single request to us rather than one per entity. The round-trips are
 * what hurt on a slow link — our own calls to HA stay parallel and LAN-local.
 */
export const getCalendar = query.batch('unchecked', async (requests: CalendarRequest[]) => {
	// The same calendar can appear on more than one card; fetch it once.
	const wanted = new Map(requests.map((r) => [calendarKey(r), r]));
	const events = new Map<string, unknown[]>();

	await Promise.all(
		[...wanted].map(async ([key, request]) => void events.set(key, await fetchEvents(request)))
	);

	return (request: CalendarRequest) => events.get(calendarKey(request)) ?? [];
});

interface ForecastRequest {
	entityId: string;
	type: 'daily' | 'hourly';
}

const forecastKey = ({ entityId, type }: ForecastRequest) => `${entityId}|${type}`;

/**
 * One entity's forecast, via HA's `weather.get_forecasts` service.
 *
 * Weather entities carried a `forecast` attribute until HA 2023.9, which is why
 * this isn't just a state read: the data now only exists as the response to a
 * service call, so it can't ride the entity stream like everything else does.
 * Degrades to [] on any error — a mirror showing today's weather without the
 * week beats a mirror showing an error.
 */
async function fetchForecast({ entityId, type }: ForecastRequest): Promise<ForecastEntry[]> {
	if (!entityId) return [];
	const { base, token } = getHaRest();
	if (!token) return [];

	try {
		const res = await fetch(`${base}/api/services/weather/get_forecasts?return_response=true`, {
			method: 'POST',
			headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
			body: JSON.stringify({ entity_id: entityId, type })
		});
		if (!res.ok) return [];
		const body = (await res.json()) as {
			service_response?: Record<string, { forecast?: ForecastEntry[] }>;
		};
		return body.service_response?.[entityId]?.forecast ?? [];
	} catch {
		return [];
	}
}

/** Batched for the same reason as `getCalendar` — see the note there. */
export const getForecast = query.batch('unchecked', async (requests: ForecastRequest[]) => {
	const wanted = new Map(requests.map((r) => [forecastKey(r), r]));
	const out = new Map<string, ForecastEntry[]>();

	await Promise.all(
		[...wanted].map(async ([key, request]) => void out.set(key, await fetchForecast(request)))
	);

	return (request: ForecastRequest) => out.get(forecastKey(request)) ?? [];
});
