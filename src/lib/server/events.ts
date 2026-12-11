import { EventEmitter } from 'node:events';

/**
 * Process-wide event bus for app changes (config edited via the panel). The
 * mirror subscribes over SSE and re-renders live — the "realtime preview".
 */
const KEY = Symbol.for('hamm.events');
const store = globalThis as unknown as { [KEY]?: EventEmitter };

export const appEvents: EventEmitter = (store[KEY] ??= new EventEmitter().setMaxListeners(0));

export type ConfigChange = { what: 'cards' | 'settings' | 'reload' };

export function emitConfigChanged(what: ConfigChange['what']): void {
	appEvents.emit('config', { what } satisfies ConfigChange);
}

/**
 * Ask every connected mirror to reload the page outright. The live-update path
 * covers config edits on its own; this is the escape hatch for the cases it
 * can't reach — a new build deployed to the Pi, or a kiosk wedged badly enough
 * that re-rendering won't clear it — without walking over to the mirror.
 */
export function emitReload(): void {
	emitConfigChanged('reload');
}
