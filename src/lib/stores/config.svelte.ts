import { browser } from '$app/environment';
import type { GroupView, PublicSettings } from '$lib/types';
import { getGroups } from '$lib/remote/layout.remote';
import { getPublicSettingsQuery } from '$lib/remote/settings.remote';

/**
 * Live app config on the client. Seeded from SSR data, then kept current by the
 * `/api/config/stream` SSE: when the panel edits the layout or settings, the
 * mirror re-fetches and re-renders without a reload — the realtime preview.
 */
class ConfigState {
	groups = $state<GroupView[]>([]);
	settings = $state<PublicSettings>({
		locale: 'en',
		theme: {},
		go2rtcUrl: '',
		activeLayoutId: null
	});

	private source: EventSource | null = null;
	private layoutId: string | null = null;
	/** True when this store should follow the active layout (the real mirror), not a fixed preview. */
	private following = false;

	setGroups(groups: GroupView[]) {
		this.groups = groups;
	}

	setLayoutId(id: string | null) {
		this.layoutId = id;
	}

	setFollowActive(follow: boolean) {
		this.following = follow;
	}

	setSettings(settings: PublicSettings) {
		this.settings = settings;
	}

	connect() {
		if (!browser || this.source) return;
		const source = new EventSource('/api/config/stream');
		this.source = source;

		source.addEventListener('config', (e) => {
			const change = JSON.parse(e.data) as { what: 'cards' | 'settings' | 'reload' };
			// Only the real mirror obeys a reload. Every page shares this store, so
			// an unguarded reload would also throw away whatever the panel has open
			// and unsaved — including the layout someone is editing right now.
			if (change.what === 'reload') {
				if (this.following) location.reload();
				return;
			}
			if (change.what === 'cards') void this.refreshGroups();
			if (change.what === 'settings') {
				void (async () => {
					await this.refreshSettings();
					if (this.following && this.settings.activeLayoutId !== this.layoutId) {
						this.layoutId = this.settings.activeLayoutId;
						await this.refreshGroups();
					}
				})();
			}
		});
	}

	private async refreshGroups() {
		if (!this.layoutId) return;
		await getGroups(this.layoutId).refresh();
		this.groups = getGroups(this.layoutId).current ?? this.groups;
	}

	private async refreshSettings() {
		await getPublicSettingsQuery().refresh();
		this.settings = getPublicSettingsQuery().current ?? this.settings;
	}

	disconnect() {
		this.source?.close();
		this.source = null;
	}
}

export const config = new ConfigState();

// During dev, Vite re-evaluates this module on HMR and creates a fresh
// `config`, but the previous instance's EventSource stays open unless we close
// it. Over a long editing session those leaked SSE streams pile up and, with
// HTTP/1.1's ~6-connections-per-host cap, eventually starve every new request —
// the panel appears to "stop saving". Closing on dispose keeps it to one.
if (import.meta.hot) {
	import.meta.hot.dispose(() => config.disconnect());
}
