import { command } from '$app/server';
import { addWebrtcCandidate, getWebrtcConfig, startWebrtc, stopWebrtc } from '$lib/server/webrtc';

export const webrtcClientConfig = command('unchecked', (entityId: string) =>
	getWebrtcConfig(entityId)
);

export const startWebrtcOffer = command(
	'unchecked',
	async ({
		entityId,
		offer
	}: {
		entityId: string;
		offer: string;
	}): Promise<{ sessionId?: string; error?: string }> => {
		try {
			return { sessionId: await startWebrtc(entityId, offer) };
		} catch (e) {
			return { error: e instanceof Error ? e.message : String(e) };
		}
	}
);

export const sendWebrtcCandidate = command(
	'unchecked',
	({ sessionId, candidate }: { sessionId: string; candidate: unknown }) =>
		addWebrtcCandidate(sessionId, candidate)
);

export const stopWebrtcSession = command('unchecked', (sessionId: string) => {
	stopWebrtc(sessionId);
});
