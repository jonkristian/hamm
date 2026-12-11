// Serves the built SvelteKit app over plain HTTP.
//
// We wrap adapter-node's handler rather than run build/index.js so we can pin
// the request scheme. Left alone, adapter-node assumes https whenever no proxy
// header says otherwise, so it builds `url.origin` as https://<host> while the
// browser sends Origin: http://<host>. SvelteKit's remote functions reject any
// non-GET whose Origin != url.origin, so every panel action 403s from a plain
// http LAN address -- i.e. from your phone. A fixed ORIGIN can't fix it either,
// since the panel is legitimately reached as localhost, a LAN IP and hamm.local.
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import compression from 'compression';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const PROTOCOL_HEADER = 'x-forwarded-proto';

// Compress dynamic responses. Static assets are already precompressed at build
// time (see vite.config.ts), so this is really for HTML and remote-function
// results -- the entity list alone is ~220 KB of JSON that gzips to ~43 KB, and
// the panel is usually reached over the Pi's none-too-generous wifi.
//
// Never SSE. `compression` buffers until it has enough bytes to make a block
// worth emitting, which for an event stream means events arrive late or not at
// all -- and the mirror's live updates ride on three of those streams.
const compress = compression({
	filter: (req, res) => {
		const type = res.getHeader('content-type');
		if (typeof type === 'string' && type.startsWith('text/event-stream')) return false;
		return compression.filter(req, res);
	}
});

export async function startServer({ port, host } = {}) {
	const listenPort = Number(port ?? process.env.PORT ?? 3000);
	const listenHost = host ?? process.env.HOST ?? '0.0.0.0';

	// Behind a real proxy the operator sets ORIGIN or PROTOCOL_HEADER themselves;
	// only take over the scheme when nothing else has.
	const pinScheme = !process.env.ORIGIN && !process.env.PROTOCOL_HEADER;
	if (pinScheme) process.env.PROTOCOL_HEADER = PROTOCOL_HEADER;

	// adapter-node reads the env above at import time, so import it after.
	const { handler } = await import(pathToFileURL(path.join(__dirname, 'build', 'handler.js')).href);

	const server = http.createServer((req, res) => {
		// Overwrite, never trust: this header must not be spoofable by a client.
		if (pinScheme) req.headers[PROTOCOL_HEADER] = 'http';
		compress(req, res, () => handler(req, res));
	});

	await new Promise((resolve, reject) => {
		server.once('error', reject);
		server.listen(listenPort, listenHost, resolve);
	});

	console.log(`Listening on http://${listenHost}:${listenPort}`);
	return server;
}

// Allow `node server.js` as well as being imported by the Electron shell.
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
	await startServer();
}
