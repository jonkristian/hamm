import type { Handle } from '@sveltejs/kit';
import { getHaClient } from '$lib/server/ha';

// Runs once when the server module is first loaded. Start connecting to Home
// Assistant immediately so state is ready for the first client and reconnection
// runs regardless of whether anyone is watching.
getHaClient();

export const handle: Handle = async ({ event, resolve }) => {
	return resolve(event);
};
