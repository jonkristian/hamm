import type { LayoutServerLoad } from './$types';
import { getPublicSettings } from '$lib/server/config';
import { getAdminUrl } from '$lib/server/net';

export const load: LayoutServerLoad = async () => {
	return { settings: getPublicSettings(), adminUrl: getAdminUrl() };
};
