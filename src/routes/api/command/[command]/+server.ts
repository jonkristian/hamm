import { error, json } from '@sveltejs/kit';
import { getCommandToken } from '$lib/server/config';
import { runCommand } from '$lib/server/commands';
import type { RequestHandler } from './$types';

/**
 * Webhook surface for physical/automation-driven control, e.g. a Home Assistant
 * automation calling `POST /api/command/layout-next` from an IKEA button. GET is
 * accepted too so a URL can be sanity-checked from a browser. Guarded by an
 * optional shared secret (the `commandToken` setting): when set, the request
 * must present it via the `X-HAMM-Token` header, a `Bearer` Authorization
 * header, or a `?token=` query param; when blank, the surface is open on the LAN.
 */
function authorized(request: Request, url: URL): boolean {
	const token = getCommandToken();
	if (!token) return true;
	const provided =
		request.headers.get('x-hamm-token') ??
		request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
		url.searchParams.get('token');
	return provided === token;
}

const handle: RequestHandler = ({ params, request, url }) => {
	if (!authorized(request, url)) error(401, 'Unauthorized');
	const result = runCommand(params.command);
	if (!result) error(404, `Unknown command: ${params.command}`);
	return json(result);
};

export const GET = handle;
export const POST = handle;
