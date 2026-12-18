import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { __resetShareLinkForTests } from '@/lib/watchlist/shareLink';
import WatchlistHomeHeading from './WatchlistHomeHeading';

const auth = vi.hoisted(() => ({
	isAuthenticated: true,
	isLoading: false,
	user: { access_token: 'token' } as { access_token: string } | null,
}));

vi.mock('@/lib/cognito/client', () => ({ useAuth: () => auth, onSignOut: () => () => {} }));

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';
const SHARE_URL = `${window.location.origin}/shared/${SHARE_ID}`;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let writeText: ReturnType<typeof vi.fn>;

const stubFetch = ({ existing = null as string | null, createStatus = 200 } = {}) => {
	fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
		if (init?.method === 'POST') return createStatus === 200 ? json({ shareId: SHARE_ID }) : json({ error: 'down' }, createStatus);
		return json({ shareId: existing });
	});
	vi.stubGlobal('fetch', fetchMock);
};

const requests = () => fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`);

const shareButton = () => screen.getByRole('button', { name: /Share|Link copied|Tap to share/ });

beforeEach(() => {
	auth.isAuthenticated = true;
	auth.user = { access_token: 'token' };
	__resetShareLinkForTests();
	writeText = vi.fn(() => Promise.resolve());
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
	stubFetch();
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('Share button', () => {
	it('isn\'t rendered when signed out', () => {
		auth.isAuthenticated = false;
		auth.user = null;
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);

		expect(screen.queryByRole('button', { name: /Share/ })).toBeNull();
		expect(fetchMock).not.toHaveBeenCalled();
	});

	it('isn\'t rendered with nothing unwatched', () => {
		render(<WatchlistHomeHeading unwatchedCount={0} canShare />);

		expect(screen.queryByRole('button', { name: /Share/ })).toBeNull();
	});

	it('isn\'t offered on a heading that doesn\'t ask for it', () => {
		render(<WatchlistHomeHeading unwatchedCount={3} />);

		expect(screen.queryByRole('button', { name: /Share/ })).toBeNull();
	});

	it('looks up an existing link when it shows, without creating one', async () => {
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);

		await waitFor(() => expect(requests()).toEqual(['GET /api/watchlist/share']));
	});

	it('copies an existing link straight away and says so', async () => {
		stubFetch({ existing: SHARE_ID });
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);
		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		await act(async () => {});

		await act(async () => {
			fireEvent.click(shareButton());
		});

		expect(writeText).toHaveBeenCalledWith(SHARE_URL);
		expect(requests()).toEqual(['GET /api/watchlist/share']);
		expect(document.querySelector('[aria-live="polite"]')?.textContent).toBe('Link copied');
	});

	it('creates the link on the first press', async () => {
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);
		await waitFor(() => expect(fetchMock).toHaveBeenCalled());

		await act(async () => {
			fireEvent.click(shareButton());
		});

		expect(requests()).toEqual(['GET /api/watchlist/share', 'POST /api/watchlist/share']);
		expect(writeText).toHaveBeenCalledWith(SHARE_URL);
	});

	it('shows a short error when the link can\'t be created, and stays usable', async () => {
		stubFetch({ createStatus: 500 });
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);

		await act(async () => {
			fireEvent.click(shareButton());
		});

		expect(screen.getByRole('alert').textContent).toBe('Couldn’t create the link. Try again.');
		expect((shareButton() as HTMLButtonElement).disabled).toBe(false);
	});

	it('asks for another tap when the browser refuses to copy after waiting for a new link', async () => {
		writeText.mockRejectedValue(Object.assign(new Error('not allowed'), { name: 'NotAllowedError' }));
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);

		await act(async () => {
			fireEvent.click(shareButton());
		});

		expect(shareButton().textContent).toContain('Tap to share');
		writeText.mockResolvedValue(undefined);
		await act(async () => {
			fireEvent.click(shareButton());
		});
		expect(writeText).toHaveBeenLastCalledWith(SHARE_URL);
		expect(requests().filter(request => request.startsWith('POST'))).toHaveLength(1);
	});

	it('shows the link to copy by hand when copying fails for another reason', async () => {
		stubFetch({ existing: SHARE_ID });
		writeText.mockRejectedValue(new Error('no clipboard'));
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);
		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		await act(async () => {});

		await act(async () => {
			fireEvent.click(shareButton());
		});

		expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe(SHARE_URL);
	});

	it('opens the share sheet on a touch screen, and closing it isn\'t an error', async () => {
		stubFetch({ existing: SHARE_ID });
		const share = vi.fn(() => Promise.reject(Object.assign(new Error('closed'), { name: 'AbortError' })));
		Object.defineProperty(navigator, 'share', { value: share, configurable: true });
		vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer: coarse)', media: query, addEventListener: () => {}, removeEventListener: () => {} }));
		render(<WatchlistHomeHeading unwatchedCount={3} canShare />);
		await waitFor(() => expect(fetchMock).toHaveBeenCalled());
		await act(async () => {});

		await act(async () => {
			fireEvent.click(shareButton());
		});

		expect(share).toHaveBeenCalledWith({ url: SHARE_URL });
		expect(writeText).not.toHaveBeenCalled();
		expect(screen.queryByRole('alert')).toBeNull();
		delete (navigator as { share?: unknown }).share;
	});
});
