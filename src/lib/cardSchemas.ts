import type { ComponentName } from './types';

/** A single editable option, rendered as a form control in the panel. */
export type Field =
	| { type: 'entity'; key: string; label: string; domain?: string }
	| { type: 'text'; key: string; label: string; placeholder?: string }
	| { type: 'icon'; key: string; label: string }
	| { type: 'boolean'; key: string; label: string }
	| { type: 'number'; key: string; label: string; min?: number; max?: number }
	| { type: 'color'; key: string; label: string }
	| { type: 'select'; key: string; label: string; options: { value: string; label: string }[] }
	/** go2rtc stream name; options are discovered at runtime, not declared here. */
	| { type: 'stream'; key: string; label: string; hint?: string }
	| { type: 'entities'; key: string; label: string; itemLabel: string; fields: Field[] };

/**
 * Size of a card's hero element (clock, temperature). The empty value is
 * medium, so an unconfigured card renders at the shared default and the
 * dropdown still shows "Medium" — `<select value="">` selects it wherever it
 * sits in the list.
 */
const HERO_SIZE: Field = {
	type: 'select',
	key: 'size',
	label: 'Size',
	options: [
		{ value: 'small', label: 'Small' },
		{ value: '', label: 'Medium' },
		{ value: 'large', label: 'Large' }
	]
};

/** Declarative option schema per card component — drives the editor UI. */
export const CARD_SCHEMAS: Record<ComponentName, Field[]> = {
	DateTime: [
		{ type: 'boolean', key: 'show_seconds', label: 'Show seconds' },
		HERO_SIZE,
		{ type: 'boolean', key: 'bold', label: 'Bold' }
	],

	Weather: [
		{ type: 'entity', key: 'entity_id', label: 'Weather entity', domain: 'weather' },
		{ type: 'entity', key: 'indoor_entity', label: 'Indoor temperature', domain: 'sensor' },
		{ type: 'boolean', key: 'show_forecast', label: 'Show forecast' },
		HERO_SIZE,
		{ type: 'boolean', key: 'bold', label: 'Bold' }
	],

	Calendar: [
		HERO_SIZE,
		{ type: 'number', key: 'days', label: 'Days ahead', min: 1, max: 60 },
		{
			type: 'entities',
			key: 'entities',
			label: 'Calendars',
			itemLabel: 'Calendar',
			fields: [
				{ type: 'entity', key: 'entity_id', label: 'Calendar', domain: 'calendar' },
				{ type: 'color', key: 'color', label: 'Colour' },
				{
					type: 'select',
					key: 'show_description',
					label: 'Description',
					options: [
						{ value: '', label: 'None' },
						{ value: 'all', label: 'All events' },
						{ value: 'next', label: 'Next only' }
					]
				},
				{
					type: 'text',
					key: 'ignore',
					label: 'Ignore',
					placeholder: 'The Bold*|Another soap*'
				},
				{ type: 'boolean', key: 'show_time', label: 'Show time' },
				{ type: 'boolean', key: 'show_rating', label: 'Show rating' }
			]
		}
	],

	Entities: [
		HERO_SIZE,
		{
			type: 'entities',
			key: 'entities',
			label: 'Entities',
			itemLabel: 'Entity',
			fields: [
				{ type: 'entity', key: 'entity_id', label: 'Entity' },
				{ type: 'text', key: 'title', label: 'Title' },
				{ type: 'icon', key: 'icon', label: 'Icon' },
				{ type: 'text', key: 'state_true', label: 'Label when on' },
				{ type: 'text', key: 'state_false', label: 'Label when off' },
				{ type: 'text', key: 'prefix', label: 'Before value' },
				{ type: 'text', key: 'suffix', label: 'After value', placeholder: 'NOK/kWh' }
			]
		}
	],

	Person: [
		HERO_SIZE,
		{ type: 'entity', key: 'entity_id', label: 'Person / tracker' },
		{ type: 'text', key: 'title', label: 'Name' },
		{ type: 'icon', key: 'icon', label: 'Icon' }
	],

	Plants: [
		HERO_SIZE,
		{ type: 'boolean', key: 'display_brightness', label: 'Show brightness' },
		{
			type: 'entities',
			key: 'entities',
			label: 'Plants',
			itemLabel: 'Plant',
			fields: [
				{ type: 'entity', key: 'entity_id', label: 'Plant', domain: 'plant' },
				{ type: 'text', key: 'title', label: 'Title' }
			]
		}
	],

	Entur: [
		HERO_SIZE,
		{
			type: 'entities',
			key: 'entities',
			label: 'Departures',
			itemLabel: 'Departure',
			fields: [
				{ type: 'entity', key: 'entity_id', label: 'Entur sensor' },
				{ type: 'text', key: 'title', label: 'Title' },
				{ type: 'text', key: 'destination', label: 'Destination' },
				{ type: 'boolean', key: 'show_next', label: 'Show next departure' },
				{ type: 'boolean', key: 'human_readable', label: 'Human-readable time' }
			]
		}
	],

	Camera: [
		{ type: 'entity', key: 'entity_id', label: 'Camera', domain: 'camera' },
		{
			type: 'stream',
			key: 'stream',
			label: 'go2rtc stream',
			hint: 'Optional. Bypasses Home Assistant, letting you pick a substream — far less bandwidth, and it connects in milliseconds instead of seconds.'
		},
		{
			type: 'entity',
			key: 'motion_entity',
			label: 'Motion sensor',
			domain: 'binary_sensor'
		},
		{ type: 'number', key: 'width', label: 'Width (%)', min: 10, max: 100 }
	]
};
