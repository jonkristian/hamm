import { dayjs } from './time';
import { getCalendar } from './remote/ha.remote';

const COLORS = [
	'#44739e',
	'#984ea3',
	'#00d2d5',
	'#ff7f00',
	'#af8d00',
	'#7f80cd',
	'#b3e900',
	'#c42e60',
	'#a65628',
	'#f781bf',
	'#8dd3c7',
	'#bebada',
	'#fb8072',
	'#80b1d3',
	'#fdb462',
	'#fccde5',
	'#bc80bd',
	'#ffed6f',
	'#c4eaff',
	'#cf8c00',
	'#1b9e77',
	'#d95f02',
	'#e7298a',
	'#e6ab02',
	'#a6761d',
	'#0097ff',
	'#00d067',
	'#f43600',
	'#4ba93b',
	'#5779bb',
	'#927acc',
	'#97ee3f',
	'#bf3947',
	'#9f5b00',
	'#f48758'
];

export function getColorByIndex(index: number): string {
	return COLORS[index % COLORS.length];
}

export interface CalendarEntityConfig {
	entity_id: string;
	color?: string;
	show_time?: boolean;
	show_rating?: boolean;
	show_description?: 'all' | 'next';
	/** Patterns whose events are dropped — see `ignoreMatcher`. */
	ignore?: string;
}

export interface CalendarEvent {
	summary?: string;
	description?: string;
	location?: string;
	start: { dateTime?: string; date?: string };
	end?: { dateTime?: string; date?: string };
	color: string;
	entity_id: string;
	show_time?: boolean;
	show_rating?: boolean;
	show_description?: 'all' | 'next';
	type_count?: number;
}

export interface CalendarDay {
	date: string;
	events: CalendarEvent[];
}

const eventStart = (e: CalendarEvent) => e.start.dateTime ?? e.start.date ?? '';

/**
 * Build a test for a card's ignore patterns: `The Bold*|Another soap*`, split on
 * `|`, with `*` standing for any run of characters and matching case-blind. A
 * pattern is anchored, so `The Bold*` means "starts with", `*gala*` means
 * "contains", and a bare `Standup` matches only that exact title.
 *
 * Everything else is escaped, so a title with brackets or a dot in it can't
 * quietly behave as a regex.
 */
export function ignoreMatcher(patterns: string | undefined): (summary: string) => boolean {
	const globs = (patterns ?? '')
		.split('|')
		.map((p) => p.trim())
		.filter(Boolean);
	if (globs.length === 0) return () => false;

	const tests = globs.map(
		(glob) =>
			new RegExp(`^${glob.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*')}$`, 'i')
	);
	return (summary) => tests.some((re) => re.test(summary));
}

/**
 * Fetch one calendar's events (via a remote query) and tag them with display
 * options.
 *
 * `refresh` forces the query to go back to the server. Remote queries cache by
 * argument for the life of the page, so a periodic reload that simply calls
 * this again gets the cached answer and the card never changes — which on a
 * mirror left running means yesterday's events all day.
 */
export async function fetchCalendar(
	entity: CalendarEntityConfig,
	days: number,
	color: string,
	refresh = false
): Promise<CalendarEvent[]> {
	const query = getCalendar({ entityId: entity.entity_id, days: days ?? 1 });
	if (refresh) await query.refresh();
	const events = (await query) as CalendarEvent[];
	// Matched against the summary as the calendar supplies it, before tidying —
	// what you'd copy out of Home Assistant is what a pattern is written against.
	const ignored = ignoreMatcher(entity.ignore);
	return events
		.filter((e) => !ignored(e.summary ?? ''))
		.map((e) => ({
			...e,
			summary: cleanSummary(e.summary, e.start.dateTime ?? e.start.date ?? ''),
			color,
			entity_id: entity.entity_id,
			show_time: entity.show_time,
			show_rating: entity.show_rating,
			show_description: entity.show_description
		}));
}

/** Group events by day (sorted), tagging each with a per-entity running count. */
export function formatCalendarEvents(events: CalendarEvent[]): CalendarDay[] {
	if (!events?.length) return [];

	const groups: Record<string, CalendarEvent[]> = {};
	for (const event of events) {
		const date = dayjs(eventStart(event)).format('YYYY-MM-DD');
		(groups[date] ??= []).push(event);
	}

	const counts: Record<string, number> = {};
	return Object.keys(groups)
		.sort((a, b) => new Date(a).getTime() - new Date(b).getTime())
		.map((date) => ({
			date,
			events: groups[date]
				.sort((a, b) => new Date(eventStart(a)).getTime() - new Date(eventStart(b)).getTime())
				.map((event) => {
					counts[event.entity_id] = (counts[event.entity_id] ?? 0) + 1;
					return { ...event, type_count: counts[event.entity_id] };
				})
		}));
}

/**
 * Trim the tail off an episode title from *arr-style calendars, which append
 * the episode name to `Show - 39x215 -` and fall back to the air date or "TBA"
 * when there isn't one. Both are noise on the mirror: the date repeats the day
 * heading the event already sits under, and TBA says only that the title is
 * unknown.
 *
 * A date is removed only when it resolves to the event's own date, so a title
 * that merely ends in one — "Independence Day - July 4, 1996" — survives.
 */
/* Greedy head, so the split lands on the *last* separator — a trailing ISO date
   carries hyphens of its own and would otherwise be split mid-date. */
const TRAILING_SEGMENT = /^(.*)\s+[-–—]\s+(.+?)\s*$/;
const PLACEHOLDER = /^(?:TBA|TBD|N\/A)$/i;

export function cleanSummary(summary: string | undefined, startsAt: string): string {
	const text = (summary ?? '').trim();
	const match = TRAILING_SEGMENT.exec(text);
	if (!match) return text;

	const [, head, tail] = match;
	if (PLACEHOLDER.test(tail)) return head;

	// Only a date, and only this event's date. dayjs without a format is lenient
	// enough for "Monday, July 20, 2026" and "2026-07-20" alike, so guard on the
	// tail looking date-ish first — otherwise it happily parses "3x05".
	if (!/\d{4}/.test(tail)) return text;
	const parsed = dayjs(new Date(tail));
	if (!parsed.isValid()) return text;
	return parsed.format('YYYY-MM-DD') === dayjs(startsAt).format('YYYY-MM-DD') ? head : text;
}
