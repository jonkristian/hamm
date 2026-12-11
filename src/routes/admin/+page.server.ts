import type { PageServerLoad } from './$types';
import {
	listLayouts,
	getGroupViews,
	getAdminSettings,
	resolveActiveLayoutId
} from '$lib/server/config';
import { getBaseUrl } from '$lib/server/net';
import { commandNames } from '$lib/server/commands';
import { COMPONENTS } from '$lib/types';

export const load: PageServerLoad = async () => {
	const layouts = listLayouts();
	const editingId = resolveActiveLayoutId() ?? layouts[0]?.id ?? null;
	return {
		layouts,
		editingId,
		activeId: resolveActiveLayoutId(),
		groups: editingId ? getGroupViews(editingId) : [],
		settings: getAdminSettings(),
		components: COMPONENTS,
		commandBaseUrl: getBaseUrl(),
		commandNames: commandNames()
	};
};
