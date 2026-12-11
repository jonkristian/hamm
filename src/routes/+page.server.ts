import type { PageServerLoad } from './$types';
import { getActiveLayoutView, getLayoutView, resolveActiveLayoutId } from '$lib/server/config';

export const load: PageServerLoad = async ({ url }) => {
	const preview = url.searchParams.get('preview');
	return {
		groups: preview ? getLayoutView(preview) : getActiveLayoutView(),
		preview,
		activeLayoutId: preview ?? resolveActiveLayoutId()
	};
};
