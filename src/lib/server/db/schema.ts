import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Application settings. Single row (id = 1). Holds the Home Assistant
 * connection details plus display preferences.
 *
 * The token goes to `/admin` so it can be edited in place, but never to the
 * mirror itself — see `getPublicSettings`, which every browser receives.
 */
export const settings = sqliteTable('settings', {
	id: integer('id').primaryKey(), // always 1
	haUrl: text('ha_url').notNull().default('homeassistant.local'),
	haPort: integer('ha_port').notNull().default(8123),
	haTls: integer('ha_tls', { mode: 'boolean' }).notNull().default(false),
	haToken: text('ha_token').notNull().default(''),
	/**
	 * Optional go2rtc base URL, e.g. `http://frigate.local:5000/api/go2rtc`.
	 *
	 * Camera cards normally signal through Home Assistant, which works but hands
	 * you whatever stream the integration decided on — for Frigate that's the
	 * full-resolution recording stream, and the offer takes ~5s to answer. Point
	 * this at go2rtc and a card can name the stream it wants (a 640x360 substream
	 * instead of 5MP) and get an answer in single-digit milliseconds.
	 */
	go2rtcUrl: text('go2rtc_url').notNull().default(''),
	/** The manually-selected layout the mirror shows; null = first by position. */
	activeLayoutId: text('active_layout_id'),
	/** Optional shared secret guarding the /api/command webhook surface; blank = open. */
	commandToken: text('command_token').notNull().default(''),
	locale: text('locale').notNull().default('en'),
	/** Design-token overrides (colors, spacing, etc.) applied on top of the defaults. */
	theme: text('theme', { mode: 'json' }).$type<Record<string, string>>().notNull().default({}),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date())
		.$onUpdateFn(() => new Date())
});

/**
 * A named arrangement the mirror can show. Multiple may exist; the active one
 * (settings.activeLayoutId) is displayed. Rows belong to a layout.
 */
export const layouts = sqliteTable('layouts', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	name: text('name').notNull().default('Layout'),
	position: integer('position').notNull().default(0)
});

/**
 * A group is a horizontal row on the mirror. Groups stack vertically (by
 * `position`); each lays its cards out as a flex row using its own controls.
 * A group with `grow` expands to fill spare vertical space — the composable
 * replacement for "pin to the bottom".
 */
export const groups = sqliteTable('groups', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	layoutId: text('layout_id').references(() => layouts.id, { onDelete: 'cascade' }),
	position: integer('position').notNull().default(0),
	label: text('label'),
	/** main-axis distribution: start | center | end | between | around */
	justify: text('justify').notNull().default('start'),
	/** cross-axis alignment: start | center | end | stretch */
	align: text('align').notNull().default('center'),
	/** spacing token between cards: sm | md | lg | xl */
	gap: text('gap').notNull().default('lg'),
	wrap: integer('wrap', { mode: 'boolean' }).notNull().default(false),
	grow: integer('grow', { mode: 'boolean' }).notNull().default(false)
});

/**
 * A vertical stack of cards inside a row. A row (group) arranges its columns
 * horizontally; a column stacks its cards top-to-bottom. `width` is a percent
 * of the row (0 = size to content); `grow` fills leftover row width.
 */
export const columns = sqliteTable('columns', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	groupId: text('group_id').references(() => groups.id, { onDelete: 'cascade' }),
	position: integer('position').notNull().default(0),
	/** cross-axis alignment of stacked cards: start | center | end | stretch */
	align: text('align').notNull().default('stretch'),
	/** spacing token between cards: sm | md | lg | xl */
	gap: text('gap').notNull().default('md'),
	/** percent of the row's width; 0 = size to content */
	width: integer('width').notNull().default(0),
	/** flex to fill leftover row width */
	grow: integer('grow', { mode: 'boolean' }).notNull().default(false)
});

/**
 * A card belongs to a group and orders within it (`position`). The free-form
 * per-component options (entity_id, entities[], show_forecast, …) live in the
 * `config` JSON blob.
 */
export const cards = sqliteTable('cards', {
	id: text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID()),
	/** Optional stable identifier for a card, preserved across export/import. */
	key: text('key'),
	columnId: text('column_id').references(() => columns.id, { onDelete: 'cascade' }),
	component: text('component').notNull(),
	position: integer('position').notNull().default(0),
	enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
	config: text('config', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({})
});

export type Settings = typeof settings.$inferSelect;
export type Layout = typeof layouts.$inferSelect;
export type NewLayout = typeof layouts.$inferInsert;
export type Group = typeof groups.$inferSelect;
export type NewGroup = typeof groups.$inferInsert;
export type Column = typeof columns.$inferSelect;
export type NewColumn = typeof columns.$inferInsert;
export type Card = typeof cards.$inferSelect;
export type NewCard = typeof cards.$inferInsert;
