import { query, command } from '$app/server';
import { getAdminSettings, getPublicSettings, updateSettings } from '$lib/server/config';
import { restartHaClient } from '$lib/server/ha';
import { emitConfigChanged } from '$lib/server/events';

export const getPublicSettingsQuery = query(() => getPublicSettings());

export const saveSettings = command('unchecked', (body: Record<string, unknown>) => {
	const patch: Record<string, unknown> = {};
	if (typeof body.haUrl === 'string') patch.haUrl = body.haUrl.trim();
	if (body.haPort !== undefined) patch.haPort = Number(body.haPort);
	if (typeof body.haTls === 'boolean') patch.haTls = body.haTls;
	if (typeof body.go2rtcUrl === 'string') patch.go2rtcUrl = body.go2rtcUrl.trim();
	if (typeof body.locale === 'string') patch.locale = body.locale;
	if (body.theme !== undefined && typeof body.theme === 'object') patch.theme = body.theme;
	// The panel edits the real token, so blank means "clear it", not "keep it".
	if (typeof body.haToken === 'string') patch.haToken = body.haToken.trim();
	if (typeof body.commandToken === 'string') patch.commandToken = body.commandToken.trim();

	updateSettings(patch);
	emitConfigChanged('settings');

	if ('haUrl' in patch || 'haPort' in patch || 'haTls' in patch || 'haToken' in patch) {
		restartHaClient();
	}
	return getAdminSettings();
});
