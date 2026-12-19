import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import SharedWatchlistBar from './SharedWatchlistBar';

vi.mock('@/lib/watchlist/sync', () => ({ useSyncedWatchlist: () => ({ watchlist: [], isLoading: false }) }));

const SHARE_ID = '7RKE2sawAICsEsyZKHWW6r';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const renderBar = (response: Response) => {
	vi.stubGlobal('fetch', vi.fn(async () => response));
	return render(
		<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
			<SharedWatchlistBar shareId={SHARE_ID} />
		</SWRConfig>
	);
};

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('SharedWatchlistBar', () => {
	it('names the list when it has a name, in full in the title for when it\'s cut short', async () => {
		const name = 'An exceptionally long name for a watchlist';
		renderBar(json({ name, films: [] }));

		const names = await screen.findAllByText(name);
		expect(names.map(element => element.tagName)).toEqual(['STRONG', 'STRONG']);
		expect(screen.getByText(/You’re viewing/).textContent).toBe(`You’re viewing ${name}`);
		expect(names[0].closest('p')?.getAttribute('title')).toBe(name);
	});

	it('keeps the existing wording without a name', async () => {
		renderBar(json({ name: null, films: [] }));

		expect(await screen.findByText('Start your own watchlist')).toBeTruthy();
		expect(screen.getByText('You’re viewing a shared watchlist')).toBeTruthy();
		expect(screen.getByText('Shared watchlist')).toBeTruthy();
		expect(screen.getByText('You’re viewing a shared watchlist').closest('p')?.hasAttribute('title')).toBe(false);
	});

	it('isn\'t shown for a link that doesn\'t open a list', async () => {
		const { container } = renderBar(json({ error: 'Not found' }, 404));

		await vi.waitFor(() => expect(container.textContent).toBe(''));
	});
});
