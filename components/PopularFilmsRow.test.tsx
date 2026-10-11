import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { buildFilmPath } from '@/lib/film-routes';
import PopularFilmsRow from './PopularFilmsRow';

const film = (id: number, title: string, poster_path: string | null = `/poster-${id}.jpg`) => ({
	id,
	title,
	poster_path,
	release_date: '2026-07-17',
});

const fetchMock = vi.fn();
const respondWith = (results: unknown[]) =>
	fetchMock.mockImplementation(async () => new Response(JSON.stringify({ results })));

// A fresh SWR cache per test, so one test's films never leak into the next.
const renderRow = () => render(
	<SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
		<PopularFilmsRow />
	</SWRConfig>
);

const label = () => screen.queryByText('Or start with a popular film');

beforeEach(() => {
	fetchMock.mockReset();
	vi.stubGlobal('fetch', fetchMock);
	// useScrollEdges (via HorizontalScrollRow) watches the strip's size;
	// jsdom has no ResizeObserver and does no layout anyway.
	vi.stubGlobal('ResizeObserver', class {
		observe() {}
		unobserve() {}
		disconnect() {}
	});
});

afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('PopularFilmsRow', () => {
	it('links each film by title alone, with no visible title or year', async () => {
		respondWith([film(1, 'The Odyssey'), film(2, 'The Fix')]);
		renderRow();

		const odyssey = await screen.findByRole('link', { name: 'The Odyssey' });
		expect(odyssey.getAttribute('href')).toBe(buildFilmPath(1, 'The Odyssey'));
		expect(screen.getByRole('link', { name: 'The Fix' }).getAttribute('href')).toBe(buildFilmPath(2, 'The Fix'));
		expect(label()).not.toBeNull();

		expect(screen.queryByText('The Odyssey')).toBeNull();
		expect(screen.queryByText(/2026/)).toBeNull();
	});

	it('skips films without a poster and shows at most 10', async () => {
		respondWith([
			film(1, 'No Poster', null),
			...Array.from({ length: 12 }, (_, i) => film(i + 2, `Film ${i + 2}`)),
		]);
		renderRow();

		await screen.findByRole('link', { name: 'Film 2' });
		const names = screen.getAllByRole('link').map(link => link.getAttribute('aria-label'));
		expect(names).toHaveLength(10);
		expect(names).not.toContain('No Poster');
		expect(names[0]).toBe('Film 2');
	});

	it('holds the space with placeholders, and no links, while loading', () => {
		fetchMock.mockImplementation(() => new Promise(() => {}));
		const { container } = renderRow();

		expect(label()).not.toBeNull();
		expect(screen.queryAllByRole('link')).toHaveLength(0);
		expect(container.querySelectorAll('[aria-hidden="true"] li')).toHaveLength(4);
	});

	it('renders nothing when the request fails', async () => {
		fetchMock.mockImplementation(async () => new Response('', { status: 500 }));
		renderRow();

		await waitFor(() => expect(label()).toBeNull());
		expect(screen.queryAllByRole('link')).toHaveLength(0);
	});

	it('renders nothing when no film has a poster', async () => {
		respondWith([film(1, 'No Poster', null)]);
		renderRow();

		await waitFor(() => expect(label()).toBeNull());
	});
});
