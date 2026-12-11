/**
 * Normalize a Home Assistant location to an `scheme://host:port` origin.
 * Accepts a bare host ("homeassistant.local", "192.168.1.100") or a full URL
 * ("http://192.168.1.100"). Used for both the WebSocket and REST base.
 */
export function normalizeHassUrl(url: string, port: number, tls: boolean): string {
	const raw = url.trim();
	const scheme = tls ? 'https' : 'http';
	const withScheme = /^https?:\/\//i.test(raw) ? raw : `${scheme}://${raw}`;
	try {
		const u = new URL(withScheme);
		if (!u.port) u.port = String(port);
		return `${u.protocol}//${u.hostname}:${u.port}`;
	} catch {
		return `${scheme}://${raw}:${port}`;
	}
}
