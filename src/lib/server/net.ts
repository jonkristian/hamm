import { networkInterfaces } from 'node:os';

// Interfaces that exist on the box but aren't how a phone would reach it.
const VIRTUAL = /^(docker|br-|veth|virbr|tun|tap|lo|vmnet|zt|tailscale)/;

/**
 * Best guess at the LAN address to reach this machine on, for the setup screen.
 * Physical interfaces win over virtual ones, so a Docker or VM bridge doesn't
 * shadow the real wifi/ethernet address.
 */
function getLanAddress(): string | null {
	const physical: string[] = [];
	const other: string[] = [];

	for (const [name, addrs] of Object.entries(networkInterfaces())) {
		for (const addr of addrs ?? []) {
			if (addr.family !== 'IPv4' || addr.internal) continue;
			(VIRTUAL.test(name) ? other : physical).push(addr.address);
		}
	}

	return physical[0] ?? other[0] ?? null;
}

/** Base URL to reach this machine on from another device, e.g. `http://192.168.1.5:3000`. */
export function getBaseUrl(): string | null {
	const host = getLanAddress();
	if (!host) return null;
	return `http://${host}:${process.env.PORT ?? 3000}`;
}

/** URL of the admin panel as reached from another device, e.g. a phone. */
export function getAdminUrl(): string | null {
	const base = getBaseUrl();
	return base ? `${base}/admin` : null;
}
