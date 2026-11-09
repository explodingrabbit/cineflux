import { configDefaults, defineConfig, type Plugin } from 'vitest/config';
import { readFileSync } from 'node:fs';
import path from 'node:path';

// Next's build turns `import shot from './shot.png'` into StaticImageData
// ({ src, width, height }), which next/image needs to size the image. Vite's
// own asset handling gives just a URL string instead, so mirror Next here —
// reading a PNG's real size from its IHDR header.
const staticImageData = (): Plugin => ({
	name: 'static-image-data',
	enforce: 'pre',
	load(id) {
		const file = id.split('?')[0];
		if (!file.endsWith('.png')) return null;
		const png = readFileSync(file);
		const data = { src: `/${path.basename(file)}`, width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
		return `export default ${JSON.stringify(data)};`;
	},
});

export default defineConfig({
	// The main tsconfig sets "jsx": "preserve" for Next's own compiler, but
	// Vite's own transform reads that same setting and can't parse JSX itself
	// — point it at a test-only tsconfig that overrides just that option, so
	// any .tsx pulled into a test's import graph still transforms.
	tsconfig: './tsconfig.vitest.json',
	plugins: [staticImageData()],
	test: {
		environment: 'jsdom',
		setupFiles: ['./vitest.setup.ts'],
		// Agent worktrees under .claude/ are full copies of the repo, and their
		// tests fail when collected from here.
		exclude: [...configDefaults.exclude, '.claude/**'],
	},
	resolve: {
		alias: {
			'@': path.resolve(import.meta.dirname, '.'),
		},
	},
});
