/** Canonical card component names (no "Card" suffix). */
export type ComponentName =
	'DateTime' | 'Weather' | 'Calendar' | 'Entities' | 'Person' | 'Plants' | 'Entur' | 'Camera';

export const COMPONENTS: ComponentName[] = [
	'DateTime',
	'Weather',
	'Calendar',
	'Entities',
	'Person',
	'Plants',
	'Entur',
	'Camera'
];

/** Row layout controls for a group. */
export type Justify = 'start' | 'center' | 'end' | 'between' | 'around';
export type Align = 'start' | 'center' | 'end' | 'stretch';
export type Gap = 'sm' | 'md' | 'lg' | 'xl';

export const JUSTIFY: Justify[] = ['start', 'center', 'end', 'between', 'around'];
export const ALIGN: Align[] = ['start', 'center', 'end', 'stretch'];
export const GAPS: Gap[] = ['sm', 'md', 'lg', 'xl'];

/**
 * A card's Size option, as a multiplier on the shared --card-* type scale.
 * Deliberately gentle: the point is to let one card carry more or less weight
 * on the wall, not to break the mirror's common rhythm. Unset reads as medium.
 */
const CARD_SCALES: Record<string, number> = { small: 0.875, large: 1.15 };
export function cardScale(size: unknown): number {
	return (typeof size === 'string' && CARD_SCALES[size]) || 1;
}

/** A card as delivered to the browser (no secrets). */
export interface CardView {
	id: string;
	key: string | null;
	columnId: string | null;
	component: string;
	position: number;
	enabled: boolean;
	config: Record<string, unknown>;
}

/** A vertical stack of cards inside a row. */
export interface ColumnView {
	id: string;
	position: number;
	align: Align;
	gap: Gap;
	/** percent of row width; 0 = size to content */
	width: number;
	grow: boolean;
	cards: CardView[];
}

/** A group (row) plus its cards, as delivered to the browser. */
export interface GroupView {
	id: string;
	position: number;
	label: string | null;
	justify: Justify;
	align: Align;
	gap: Gap;
	wrap: boolean;
	grow: boolean;
	columns: ColumnView[];
}

/** A named arrangement, as listed in the admin layout bar. */
export interface LayoutView {
	id: string;
	name: string;
	position: number;
}

/**
 * The runtime object passed to a card component: the card's config merged with
 * the live entity state(s). Loosely typed because each component reads a
 * different, config-driven shape.
 */
export type CardItem = Record<string, any>;

/**
 * Public display settings sent to the browser — never includes the HA token.
 *
 * `go2rtcUrl` is here because the mirror itself opens the WebRTC connection, so
 * the browser needs the address. It's a LAN URL, not a credential.
 */
export interface PublicSettings {
	locale: string;
	theme: Record<string, string>;
	go2rtcUrl: string;
	activeLayoutId: string | null;
}

/**
 * Settings shown in the admin panel, including the raw HA token so the field
 * can be edited like any other.
 *
 * This is deliberate, and it means the token is in `/admin`'s SSR payload —
 * readable by anything that can reach the panel, which has no authentication.
 * Fine for a LAN mirror; do not reuse this shape anywhere reachable off-LAN,
 * and never merge it into `PublicSettings` (that one goes to every mirror).
 */
export interface AdminSettings {
	haUrl: string;
	haPort: number;
	haTls: boolean;
	haToken: string;
	go2rtcUrl: string;
	locale: string;
	theme: Record<string, string>;
	commandToken: string;
}

/** Connection lifecycle of the server's Home Assistant client. */
export type HaStatus =
	'idle' | 'connecting' | 'connected' | 'reconnecting' | 'auth_failed' | 'unconfigured';

/**
 * One entry of a weather forecast.
 *
 * Shaped like the `forecast` attribute weather entities used to carry, because
 * that is what `weather.get_forecasts` returns — HA moved the data to a service
 * call in 2023.9 but kept the shape.
 */
export interface ForecastEntry {
	datetime: string;
	condition?: string;
	temperature?: number;
	templow?: number;
	wind_speed?: number;
	wind_bearing?: number;
	precipitation?: number;
	precipitation_probability?: number;
}

/** A Home Assistant entity state, as streamed to the browser. */
export interface EntityState {
	entity_id: string;
	state: string;
	attributes: Record<string, unknown>;
	last_changed?: string;
	last_updated?: string;
}
