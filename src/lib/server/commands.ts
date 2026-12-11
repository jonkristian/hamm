import { cycleActiveLayout } from './config';
import { emitReload } from './events';

/**
 * Registry for the `/api/command/<name>` webhook surface. Each command is a
 * named server action a physical trigger (a Home Assistant automation calling
 * the endpoint) can invoke — starting with cycling the mirror's layout. Adding a
 * command is one entry here; the route and its auth are shared.
 */
export interface CommandResult {
	ok: boolean;
	[key: string]: unknown;
}

const commands: Record<string, () => CommandResult> = {
	'layout-next': () => {
		const layout = cycleActiveLayout('next');
		return { ok: layout !== null, layout };
	},
	'layout-prev': () => {
		const layout = cycleActiveLayout('prev');
		return { ok: layout !== null, layout };
	},
	reload: () => {
		emitReload();
		return { ok: true };
	}
};

/** Run a command by name, or null if no such command is registered. */
export function runCommand(name: string): CommandResult | null {
	const handler = commands[name];
	return handler ? handler() : null;
}

/** The registered command names, for the settings panel's copy-paste URLs. */
export function commandNames(): string[] {
	return Object.keys(commands);
}
