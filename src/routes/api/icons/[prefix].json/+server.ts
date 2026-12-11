import { error } from '@sveltejs/kit';
import { getIcons } from '@iconify/utils';
import type { IconifyJSON } from '@iconify/types';
import type { RequestHandler } from './$types';

/**
 * A local Iconify API, speaking the same protocol as api.iconify.design:
 * `GET /api/icons/mdi.json?icons=door,flower` returns just those icons.
 *
 * The mirror has no business reaching the internet to draw a door. It may not
 * even have a route there, and it renders icons chosen by Home Assistant at
 * runtime — so we can't enumerate them at build time and bundle the SVGs.
 * Serving the collection ourselves keeps the runtime lookup but makes it local:
 * the browser still asks for the handful of icons on screen, and gets them from
 * a few hundred bytes over loopback instead of a WAN round-trip.
 */

/** Loaded on first request, not at boot — the mdi collection is ~3 MB of JSON. */
const loaders: Record<string, () => Promise<IconifyJSON>> = {
	mdi: () => import('@iconify-json/mdi/icons.json').then((m) => m.default as IconifyJSON)
};

const cache = new Map<string, Promise<IconifyJSON>>();

function collection(prefix: string): Promise<IconifyJSON> | null {
	const load = loaders[prefix];
	if (!load) return null;
	let pending = cache.get(prefix);
	if (!pending) {
		pending = load();
		cache.set(prefix, pending);
	}
	return pending;
}

export const GET: RequestHandler = async ({ params, url, setHeaders }) => {
	const pending = collection(params.prefix);
	if (!pending) error(404, `no icon collection '${params.prefix}'`);

	const names = (url.searchParams.get('icons') ?? '').split(',').filter(Boolean);
	if (!names.length) error(400, 'no icons requested');

	// The third argument matters: it reports unknown names back as `not_found`.
	// Without it Iconify never learns the icon is missing and re-requests it.
	const subset = getIcons(await pending, names, true);
	if (!subset) error(404, 'no matching icons');

	// An icon's artwork never changes under its name, so this is safe to keep.
	setHeaders({ 'cache-control': 'public, max-age=604800' });
	return Response.json(subset);
};
