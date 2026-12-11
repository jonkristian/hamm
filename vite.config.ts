import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// `precompress` writes .gz/.br next to every static asset at build time,
			// so the Pi ships compressed JS/CSS/fonts without spending CPU on it.
			adapter: adapter({ precompress: true }),
			// Experimental remote functions (query/command) — type-safe RPC that
			// replaces the hand-rolled /api CRUD routes.
			experimental: {
				remoteFunctions: true
			},
			typescript: {
				config: (config) => {
					config.include.push('../drizzle.config.ts');
				}
			}
		})
	],
	// Tests run in node, but against Svelte's browser build so runes are live.
	resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
	test: {
		include: ['src/**/*.test.ts'],
		environment: 'node'
	}
});
