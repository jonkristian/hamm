// HAMM Electron shell: hosts the SvelteKit (adapter-node) server in-process and
// shows it fullscreen in a kiosk window. The server binds to 0.0.0.0 so the
// remote control panel stays reachable from other devices on the network.
import { app, BrowserWindow, powerSaveBlocker } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from './server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Don't add --no-sandbox here. It makes Chromium's /dev/shm allocation fail
// intermittently (~75% of launches on a 7.x kernel), killing the renderer at
// startup and leaving a black window over a healthy server. The sandbox works
// unprivileged wherever user namespaces are enabled, and the .deb installs
// chrome-sandbox setuid root as a fallback.

const PORT = Number(process.env.PORT ?? 3000);
process.env.PORT = String(PORT);
process.env.HOST = process.env.HOST ?? '0.0.0.0';
process.env.DATABASE_URL =
	process.env.DATABASE_URL ?? path.join(app.getPath('userData'), 'hamm.db');
process.env.MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? path.join(__dirname, 'drizzle');

function createWindow() {
	const win = new BrowserWindow({
		fullscreen: true,
		kiosk: true,
		backgroundColor: '#000000',
		autoHideMenuBar: true,
		webPreferences: { contextIsolation: true, nodeIntegration: false }
	});

	win.webContents.on('dom-ready', () => {
		win.webContents.insertCSS('*{cursor:none !important}');
	});

	win.loadURL(`http://localhost:${PORT}/`);
	return win;
}

app.whenReady().then(async () => {
	powerSaveBlocker.start('prevent-display-sleep');
	try {
		await startServer();
	} catch (e) {
		console.error('[hamm] server failed to start:', e);
	}
	createWindow();

	app.on('activate', () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on('window-all-closed', () => app.quit());
