import { query, command } from '$app/server';
import * as config from '$lib/server/config';

// Reads
export const getLayouts = query(() => config.listLayouts());
export const getGroups = query('unchecked', (layoutId: string) => config.getGroupViews(layoutId));
// No id exports every layout; an id exports just that one.
export const exportConfig = query('unchecked', (layoutId?: string) =>
	config.exportConfig(layoutId)
);

// Layout mutations
export const createLayout = command('unchecked', (input: { name?: string }) =>
	config.createLayout(input.name)
);

export const renameLayout = command('unchecked', ({ id, name }: { id: string; name: string }) => {
	config.updateLayout(id, { name });
});

export const deleteLayout = command('unchecked', (id: string) => config.deleteLayout(id));

export const setActiveLayout = command('unchecked', (id: string) => config.setActiveLayout(id));

// Publish a whole draft layout tree (structure + node props + card configs) in
// one transaction. Backs the admin Save button. See config.saveLayout.
export const saveLayout = command(
	'unchecked',
	({ layoutId, rows }: { layoutId: string; rows: config.SaveRow[] }) => {
		config.saveLayout(layoutId, rows);
	}
);

// Import a HAMM export as new layouts. Shape checking lives in importLayout,
// which accepts both the current { layouts: [...] } form and the older
// { groups: [...] } one.
export const importConfig = command('unchecked', (doc: Record<string, unknown>) =>
	config.importLayout(doc)
);
