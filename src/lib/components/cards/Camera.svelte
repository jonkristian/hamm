<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import type { CardItem } from '$lib/types';
	import { config } from '$lib/stores/config.svelte';
	import { ha } from '$lib/stores/ha.svelte';
	import {
		sendWebrtcCandidate,
		startWebrtcOffer,
		stopWebrtcSession,
		webrtcClientConfig
	} from '$lib/remote/webrtc.remote';

	let { item }: { item: CardItem } = $props();

	/**
	 * Optional motion indicator. Frigate publishes a binary_sensor per camera
	 * (`_motion`, `_occupancy`, and per-object ones like `_person`), so this is
	 * any binary_sensor rather than anything Frigate-specific.
	 */
	const motion = $derived(
		typeof item.motion_entity === 'string' ? ha.get(item.motion_entity) : undefined
	);
	const moving = $derived(motion?.state === 'on');

	let video = $state<HTMLVideoElement>();
	let status = $state<'connecting' | 'live' | 'error'>('connecting');
	/** No entity chosen — the one failure a retry can never fix. */
	let unconfigured = $state(false);

	let pc: RTCPeerConnection | null = null;
	/** Signaling: an SSE via Home Assistant, or a websocket straight to go2rtc. */
	let source: EventSource | null = null;
	let socket: WebSocket | null = null;
	let sessionId: string | null = null;
	/** ICE candidates found before HA gave us a session to send them to. */
	let queuedCandidates: RTCIceCandidateInit[] = [];

	// The mirror runs unattended for weeks on a link that may drop, so every
	// failure here has to heal itself: tear the session down and re-offer with
	// backoff. `generation` fences the async work — an abandoned attempt's
	// callbacks must never touch the state of the one that replaced it.
	let generation = 0;
	/** Reactive: the overlay distinguishes a first connect from a reconnect. */
	let attempt = $state(0);
	let retryTimer: ReturnType<typeof setTimeout> | null = null;
	let setupTimer: ReturnType<typeof setTimeout> | null = null;
	let destroyed = false;

	/** A fresh offer gets this long to reach `connected` before we re-offer. */
	const SETUP_TIMEOUT_MS = 20_000;
	const MAX_BACKOFF_MS = 30_000;
	/** Long enough for host candidates (~40ms), too short to wait on STUN. */
	const HOST_GATHER_MS = 600;
	/** After this many failures, stop implying it's about to work. */
	const ATTEMPTS_BEFORE_UNAVAILABLE = 3;

	// Width is a percentage of the available column width; empty = fill (100%).
	const width = $derived(typeof item.width === 'number' ? `${item.width}%` : '100%');

	/**
	 * Let host candidates land, then send — don't wait for the full gather.
	 *
	 * This is the fix. Waiting for `complete` meant waiting on HA's internet STUN
	 * servers, measured at 7.6s, and the wait timed out at 2.5s anyway — so the
	 * offer went out partial *and* three seconds late, having also dropped every
	 * candidate gathered in the meantime. Host candidates arrive in ~40ms and are
	 * enough to start checking; the slow ones trickle in behind us.
	 */
	function waitForHostCandidates(peer: RTCPeerConnection): Promise<void> {
		if (peer.iceGatheringState === 'complete') return Promise.resolve();
		return new Promise((resolve) => {
			const done = () => {
				peer.removeEventListener('icegatheringstatechange', check);
				clearTimeout(timer);
				resolve();
			};
			const check = () => peer.iceGatheringState === 'complete' && done();
			const timer = setTimeout(done, HOST_GATHER_MS);
			peer.addEventListener('icegatheringstatechange', check);
		});
	}

	/**
	 * The STUN/TURN servers Home Assistant recommends — all of them, exactly as
	 * its own frontend uses them.
	 *
	 * Skipping them looks tempting: on a LAN the winning pair is host-to-host at
	 * ~1ms, and gathering against HA's internet STUN took 7.6s versus 154ms with
	 * none. But that 7.6s was never the problem — *waiting* for it was, and we no
	 * longer do (see `waitForHostCandidates`). Meanwhile host-only ICE genuinely
	 * fails on some browsers, so dropping these buys nothing and costs a whole
	 * failed attempt when it's wrong. Slow candidates simply trickle in late and
	 * go unused.
	 */
	async function iceServersFor(entityId: string): Promise<RTCIceServer[]> {
		try {
			const cfg = (await webrtcClientConfig(entityId)) as {
				configuration?: { iceServers?: RTCIceServer[] };
			};
			return cfg?.configuration?.iceServers ?? [];
		} catch {
			// Signaling still works; ICE just has host candidates to work with.
			return [];
		}
	}

	/** Hand a candidate to HA, or hold it until there's a session to hand it to. */
	function sendCandidate(init: RTCIceCandidateInit) {
		if (!sessionId) {
			queuedCandidates.push(init);
			return;
		}
		void sendWebrtcCandidate({ sessionId, candidate: init });
	}

	function clearTimers() {
		if (setupTimer) clearTimeout(setupTimer);
		if (retryTimer) clearTimeout(retryTimer);
		setupTimer = retryTimer = null;
	}

	/** Drop the session and invalidate everything still in flight for it. */
	function teardown() {
		generation++;
		clearTimers();
		queuedCandidates = [];
		source?.close();
		source = null;
		if (socket) {
			// Drop the handlers first — closing would otherwise fire onclose and
			// book a retry for a session we're deliberately abandoning.
			socket.onclose = socket.onerror = socket.onmessage = null;
			socket.close();
			socket = null;
		}
		if (sessionId) {
			void stopWebrtcSession(sessionId);
			sessionId = null;
		}
		pc?.close();
		pc = null;
	}

	/**
	 * Log why, then re-offer after a backoff. Never gives up.
	 *
	 * `reason` is for the console, never the mirror: a wall-mounted display has
	 * nothing useful to say to a passer-by about a DTLS fingerprint, and the
	 * overlay used to print raw exception text ("Failed to fetch") at them.
	 */
	function retry(reason: string) {
		if (destroyed) return;
		console.warn(`[camera] ${item.entity_id}: ${reason} — attempt ${attempt + 1}, retrying`);
		teardown();
		retryTimer = setTimeout(() => void start(), Math.min(2000 * 2 ** attempt, MAX_BACKOFF_MS));
		attempt++;
		// Keep saying "connecting" while it's plausibly still coming up.
		status = attempt >= ATTEMPTS_BEFORE_UNAVAILABLE ? 'error' : 'connecting';
	}

	/**
	 * The peer is identical whichever way we signal; only the wire differs.
	 * `onCandidate` receives our local candidates as they're discovered.
	 */
	function createPeer(
		gen: number,
		iceServers: RTCIceServer[],
		onCandidate: (c: RTCIceCandidate) => void
	): RTCPeerConnection {
		const peer = new RTCPeerConnection({ iceServers });
		pc = peer;
		peer.addTransceiver('video', { direction: 'recvonly' });
		peer.addTransceiver('audio', { direction: 'recvonly' });

		peer.ontrack = (e) => {
			if (gen === generation && video && e.streams[0]) video.srcObject = e.streams[0];
		};
		peer.onconnectionstatechange = () => {
			if (gen !== generation) return;
			const s = peer.connectionState;
			console.debug('[camera] connectionState', s);
			if (s === 'connected') {
				clearTimers();
				attempt = 0;
				status = 'live';
			} else if (s === 'disconnected') {
				// Transient — ICE usually recovers on its own. Say so, but
				// re-offer if it doesn't come back.
				status = 'connecting';
				setupTimer ??= setTimeout(() => retry('connection dropped'), SETUP_TIMEOUT_MS);
			} else if (s === 'failed') {
				retry('ICE failed to find a working path');
			}
		};
		peer.onicecandidate = (e) => {
			if (gen !== generation || !e.candidate) return;
			onCandidate(e.candidate);
		};
		return peer;
	}

	/** Apply an answer, or re-offer if the browser won't have it. */
	async function applyAnswer(peer: RTCPeerConnection, sdp: string) {
		try {
			await peer.setRemoteDescription({ type: 'answer', sdp });
		} catch (e) {
			retry(e instanceof Error ? e.message : 'the answer was rejected');
		}
	}

	/** Add a remote candidate, loudly. Never silent — see the HA path's note. */
	async function addRemoteCandidate(peer: RTCPeerConnection, init: RTCIceCandidateInit) {
		try {
			await peer.addIceCandidate(init);
		} catch (e) {
			console.warn('[camera] rejected a remote ICE candidate', init, e);
		}
	}

	/**
	 * Signal go2rtc directly over its websocket.
	 *
	 * Worth the second code path: the same offer that Home Assistant's Frigate
	 * integration takes ~5s to answer, go2rtc answers in ~9ms — and only here can
	 * a card name its stream, so the mirror can take a 640x360 substream instead
	 * of a 5MP one it immediately scales down.
	 */
	async function startViaGo2rtc(
		gen: number,
		base: string,
		stream: string,
		iceServers: RTCIceServer[]
	) {
		const url = `${base.replace(/^http/, 'ws')}/api/ws?src=${encodeURIComponent(stream)}`;
		const ws = new WebSocket(url);
		socket = ws;

		const peer = createPeer(gen, iceServers, (c) => {
			if (ws.readyState === WebSocket.OPEN) {
				ws.send(JSON.stringify({ type: 'webrtc/candidate', value: c.candidate }));
			}
		});

		ws.onerror = () => {
			if (gen === generation) retry(`cannot reach go2rtc at ${base}`);
		};
		ws.onclose = () => {
			// Only a problem before we're up; after that the media flows on its own.
			if (gen === generation && status !== 'live') retry('go2rtc closed the connection');
		};
		ws.onmessage = async (ev) => {
			if (gen !== generation) return;
			let msg: { type?: string; value?: unknown };
			try {
				msg = JSON.parse(ev.data);
			} catch {
				return;
			}
			if (msg.type === 'webrtc/answer' && typeof msg.value === 'string') {
				await applyAnswer(peer, msg.value);
			} else if (msg.type === 'webrtc/candidate' && typeof msg.value === 'string') {
				// go2rtc trickles bare candidate strings; everything is on mid 0.
				await addRemoteCandidate(peer, { candidate: msg.value, sdpMLineIndex: 0 });
			} else if (msg.type === 'error') {
				retry(`go2rtc: ${String(msg.value ?? 'unknown error')}`);
			}
		};
		ws.onopen = async () => {
			const offer = await peer.createOffer();
			await peer.setLocalDescription(offer);
			await waitForHostCandidates(peer);
			if (gen !== generation || ws.readyState !== WebSocket.OPEN) return;
			ws.send(JSON.stringify({ type: 'webrtc/offer', value: peer.localDescription?.sdp ?? '' }));
		};
	}

	/** Signal through Home Assistant: offer over a command, answer back over SSE. */
	async function startViaHomeAssistant(gen: number, entityId: string, iceServers: RTCIceServer[]) {
		const peer = createPeer(gen, iceServers, (c) =>
			// Queued when there's no session yet: gathering starts at
			// setLocalDescription, which is before HA has answered, so these
			// used to be dropped on the floor.
			sendCandidate({
				candidate: c.candidate,
				sdpMid: c.sdpMid,
				sdpMLineIndex: c.sdpMLineIndex
			})
		);

		const offer = await peer.createOffer();
		await peer.setLocalDescription(offer);
		await waitForHostCandidates(peer);
		if (gen !== generation) return;

		const res = await startWebrtcOffer({ entityId, offer: peer.localDescription?.sdp ?? '' });
		if (gen !== generation) return;
		if (res.error || !res.sessionId) {
			retry(res.error ?? 'Home Assistant returned no session');
			return;
		}
		sessionId = res.sessionId;

		// Flush whatever gathered while HA was making up its mind.
		const queued = queuedCandidates;
		queuedCandidates = [];
		for (const c of queued) sendCandidate(c);

		source = new EventSource(`/api/webrtc/${sessionId}`);
		source.addEventListener('signal', async (ev) => {
			if (gen !== generation) return;
			const msg = JSON.parse((ev as MessageEvent).data) as Record<string, unknown>;
			console.debug('[camera] signal', msg);
			if (msg.type === 'answer' && typeof msg.answer === 'string') {
				await applyAnswer(peer, msg.answer);
			} else if (msg.type === 'candidate' && msg.candidate) {
				// A bare string carries no sdpMid/sdpMLineIndex, and addIceCandidate
				// rejects it outright — so name the m-line it can only belong to.
				// (Everything is BUNDLEd onto mid 0.)
				const cand: RTCIceCandidateInit =
					typeof msg.candidate === 'string'
						? { candidate: msg.candidate, sdpMLineIndex: 0 }
						: (msg.candidate as RTCIceCandidateInit);
				await addRemoteCandidate(peer, cand);
			} else if (msg.type === 'error') {
				retry(`Home Assistant: ${String(msg.message ?? msg.code ?? 'unknown error')}`);
			}
		});
	}

	async function start() {
		if (destroyed) return;
		teardown();
		const gen = generation;
		if (attempt < ATTEMPTS_BEFORE_UNAVAILABLE) status = 'connecting';

		const entityId = item.entity_id as string | undefined;
		if (!entityId) {
			// Misconfiguration, not a transport failure — retrying can't fix it.
			unconfigured = true;
			status = 'error';
			return;
		}
		unconfigured = false;

		// Catches every way an offer can fail to come up, including the ones that
		// used to hang silently on "Connecting…": a stalled offer, an answer that
		// never arrives, or dead signaling.
		setupTimer = setTimeout(() => retry('timed out waiting for the stream'), SETUP_TIMEOUT_MS);

		try {
			// Same ICE servers either way. go2rtc is on our LAN and needs no help
			// being found, but the *browser* still does: host-only ICE fails outright
			// on some of them, and these cost one 4ms call to have in reserve.
			const iceServers = await iceServersFor(entityId);
			if (gen !== generation) return;

			const stream = typeof item.stream === 'string' ? item.stream.trim() : '';
			const base = config.settings.go2rtcUrl?.trim().replace(/\/+$/, '') ?? '';

			if (stream && base) await startViaGo2rtc(gen, base, stream, iceServers);
			else await startViaHomeAssistant(gen, entityId, iceServers);
		} catch (e) {
			if (gen !== generation) return;
			retry(e instanceof Error ? e.message : String(e));
		}
	}

	onMount(() => {
		void start();
	});
	onDestroy(() => {
		destroyed = true;
		teardown();
	});
</script>

<div class="card camera" style:width>
	<video bind:this={video} autoplay muted playsinline></video>
	{#if moving && status === 'live'}
		<span class="motion" aria-label="Motion"></span>
	{/if}
	{#if status !== 'live'}
		<!--
			Four states, and none of them is an exception string. The console has the
			detail; a mirror on a wall just needs to say whether the picture is coming.
		-->
		<div class="overlay">
			{#if unconfigured}
				No camera selected
			{:else if status === 'error'}
				Camera unavailable
			{:else if attempt > 0}
				Reconnecting…
			{:else}
				Connecting…
			{/if}
		</div>
	{/if}
</div>

<style>
	.camera {
		position: relative;
		aspect-ratio: 16 / 9;
		border-radius: 10px;
		overflow: hidden;
		background: #0a0a0a;
	}
	video {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}
	/* Sized to the card rather than a fixed pixel count, so it stays proportionate
	   whatever width the camera is given. Fades in rather than appearing, and
	   doesn't pulse — a mirror is watched out of the corner of the eye, and a
	   blinking light there is the sort of thing you end up taping over. */
	.motion {
		position: absolute;
		top: 4%;
		right: 3%;
		width: clamp(8px, 3.5%, 22px);
		aspect-ratio: 1;
		border-radius: 50%;
		background: var(--color-alert);
		box-shadow: 0 0 0 2px rgb(0 0 0 / 0.45);
		animation: motion-in 0.25s ease-out;
	}
	@keyframes motion-in {
		from {
			opacity: 0;
			transform: scale(0.6);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.motion {
			animation: none;
		}
	}
	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		text-align: center;
		padding: 0.5rem;
		color: var(--color-secondary);
		font-size: var(--card-content);
	}
</style>
