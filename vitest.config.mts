import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
	// tsconfig.json sets "jsx": "preserve" for Next's own compiler, but Vite's
	// own transform reads that same setting and can't parse JSX itself — point
	// it at a test-only tsconfig that overrides just that option, so any .tsx
	// pulled into a test's import graph still transforms.
	tsconfig: './tsconfig.vitest.json',
	test: {
		environment: 'jsdom',
		setupFiles: ['./vitest.setup.ts'],
	},
	resolve: {
		alias: {
			'@': path.resolve(import.meta.dirname, '.'),
		},
	},
});
