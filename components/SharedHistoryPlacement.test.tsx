import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import type { ReactNode } from 'react';
import { recordVisit, __resetSharedHistoryForTests } from '@/lib/hooks/useSharedHistory';
import { __resetLocalStorageStateForTests } from '@/lib/hooks/useLocalStorageState';
import { __resetWatchlistForTests, type WatchlistEntry } from '@/lib/watchlist';
import FewFilmsHome from './FewFilmsHome';
import ManyFilmsHome from './ManyFilmsHome';
import NewUserHome from './NewUserHome';

vi.mock('@/lib/cognito/client', async () => {
	const { fakeAuthClient } = await import('@/lib/cognito/client.fake');
	return fakeAuthClient({ isAuthenticated: false, isLoading: false, user: null });
});

vi.mock('./WatchlistSuggestions', () => ({ default: () => <section>Suggested row</section> }));

const entry = (filmId: number): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
});

const seedWatchlist = (count: number) => {
	window.localStorage.setItem('cineflux:watchlist', JSON.stringify(Array.from({ length: count }, (_, i) => entry(i + 1))));
};

const renderHome = (home: ReactNode) => render(<SWRConfig value={{ provider: () => new Map() }}>{home}</SWRConfig>);

const sharedSection = () => screen.getByRole('heading', { name: 'Watchlists you’ve viewed' }).closest('section')!;

// Nothing on screen after it: only the phone's fixed filter bar and closed
// dialogs may follow in the markup.
const expectLast = (container: HTMLElement, section: HTMLElement) => {
	const textAfter = [...container.querySelectorAll('section, p, h2, h3, ul')]
		.filter(el => !section.contains(el) && section.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
		.filter(el => !el.closest('dialog'));
	expect(textAfter).toEqual([]);
};

beforeEach(() => {
	vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
	__resetWatchlistForTests();
	__resetLocalStorageStateForTests();
	__resetSharedHistoryForTests();
	window.localStorage.clear();
	recordVisit({ shareId: '7RKE2sawAICsEsyZKHWW6r', name: 'Sam’s watchlist', filmCount: 3, posterPaths: [] });
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('Shared watchlists placement', () => {
	it('ends What to watch with few films, after the Suggested row', () => {
		seedWatchlist(2);
		const { container } = renderHome(<FewFilmsHome />);

		const section = sharedSection();
		expect(screen.getByText('Suggested row').compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expectLast(container, section);
	});

	it('ends What to watch with many films, after the Suggested row', () => {
		seedWatchlist(10);
		const { container } = renderHome(<ManyFilmsHome />);

		const section = sharedSection();
		expect(screen.getByText('Suggested row').compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expectLast(container, section);
	});

	it('ends the first-visit page', () => {
		const { container } = renderHome(<NewUserHome />);

		expectLast(container, sharedSection());
	});
});
