import { describe, expect, it, vi } from 'vitest';
import { getUserSub } from './server';

// The real module does `import "server-only"`, which throws unconditionally
// under vitest's default module resolution (no `react-server` condition
// set) — this isn't a no-op here like it would be under Next's actual
// server runtime, so it has to be stubbed out. vi.mock calls are hoisted
// above imports by vitest's transform, so this still takes effect before
// './server' above is actually evaluated.
vi.mock('server-only', () => ({}));

const request = (headers?: Record<string, string>): Request =>
	new Request('http://localhost/api/watchlist/sync', { headers });

describe('getUserSub', () => {
	it('returns null when there is no Authorization header', async () => {
		const verifier = { verify: vi.fn() };
		const sub = await getUserSub(request(), verifier);
		expect(sub).toBeNull();
		expect(verifier.verify).not.toHaveBeenCalled();
	});

	it('returns null for a non-Bearer scheme', async () => {
		const verifier = { verify: vi.fn() };
		const sub = await getUserSub(request({ authorization: 'Basic abc123' }), verifier);
		expect(sub).toBeNull();
		expect(verifier.verify).not.toHaveBeenCalled();
	});

	it('returns null when verification fails', async () => {
		const verifier = { verify: vi.fn().mockRejectedValue(new Error('bad token')) };
		const sub = await getUserSub(request({ authorization: 'Bearer sometoken' }), verifier);
		expect(sub).toBeNull();
	});

	it('returns the sub claim when verification succeeds', async () => {
		const verifier = { verify: vi.fn().mockResolvedValue({ sub: 'user-123' }) };
		const sub = await getUserSub(request({ authorization: 'Bearer sometoken' }), verifier);
		expect(sub).toBe('user-123');
	});

	it('strips the Bearer prefix before verifying', async () => {
		const verifier = { verify: vi.fn().mockResolvedValue({ sub: 'user-123' }) };
		await getUserSub(request({ authorization: 'Bearer sometoken' }), verifier);
		expect(verifier.verify).toHaveBeenCalledWith('sometoken');
	});
});
