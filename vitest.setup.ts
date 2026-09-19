import { vi } from 'vitest';

// `import "server-only"` throws unconditionally under vitest's default
// module resolution (no `react-server` condition set) — not a no-op here
// like it is under Next's actual server runtime. Stubbed globally so every
// server-side module can be imported under test without repeating this in
// each test file.
vi.mock('server-only', () => ({}));
