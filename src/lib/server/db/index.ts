import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import Database from 'better-sqlite3';
import { existsSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { env } from '$env/dynamic/private';
import * as schema from './schema';

const dbPath = env.DATABASE_URL ?? 'local.db';

// Ensure the parent directory exists (e.g. a data dir on the Pi).
const dir = dirname(resolve(dbPath));
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

const client = new Database(dbPath);
client.pragma('journal_mode = WAL');
client.pragma('foreign_keys = ON');

export const db = drizzle(client, { schema });

// Apply any pending migrations on startup. Idempotent — safe to run every boot.
// MIGRATIONS_DIR lets the Electron build point at the bundled drizzle folder.
migrate(db, { migrationsFolder: env.MIGRATIONS_DIR ?? resolve('drizzle') });
