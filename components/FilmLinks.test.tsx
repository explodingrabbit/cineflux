import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { WatchProvider, WatchProviders } from '@/lib/tmdb/film';
import FilmLinks from './FilmLinks';

afterEach(cleanup);

const WATCH_LINK = 'https://www.themoviedb.org/movie/593/watch?locale=AU';

const provider = (id: number, name: string): WatchProvider => ({ provider_id: id, provider_name: name, logo_path: null, display_priority: id });

const renderIcons = (providers: WatchProviders) =>
	render(<FilmLinks providers={{ link: WATCH_LINK, ...providers }} imdbId="tt0069293" wikidataId={null} tmdbId={593} variant="icons" />);

const providerLinks = () => screen.getAllByRole('link').filter(link => link.getAttribute('href') === WATCH_LINK);

describe('FilmLinks icons', () => {
	it('names each provider with how it\'s offered, under its first group only', () => {
		renderIcons({
			free: [provider(1, 'SBS On Demand')],
			flatrate: [provider(2, 'Netflix')],
			rent: [provider(1, 'SBS On Demand'), provider(3, 'Apple TV')],
		});

		expect(providerLinks().map(link => link.getAttribute('aria-label'))).toEqual([
			'SBS On Demand, Free (opens in a new tab)',
			'Netflix, Stream (opens in a new tab)',
			'Apple TV, Rent or Buy (opens in a new tab)',
		]);
		expect(screen.getByText('Netflix · Stream')).toBeTruthy();
	});

	it('shows four providers when there are four', () => {
		renderIcons({ flatrate: [1, 2, 3, 4].map(id => provider(id, `Provider ${id}`)) });

		expect(providerLinks()).toHaveLength(4);
		expect(screen.queryByText(/^\+/)).toBeNull();
	});

	it('shows three and a count, linking to the watch page, when there are more', () => {
		renderIcons({ flatrate: [1, 2, 3, 4, 5, 6].map(id => provider(id, `Provider ${id}`)) });

		const links = providerLinks();
		expect(links).toHaveLength(4);
		expect(links[3].getAttribute('aria-label')).toBe('3 more ways to watch (opens in a new tab)');
		expect(links[3].textContent).toBe('+3');
	});

	it('links to the film on other sites, each opening in a new tab', () => {
		renderIcons({});

		for (const name of ['TMDB', 'IMDb', 'Letterboxd']) {
			const link = screen.getByRole('link', { name: `${name} (opens in a new tab)` });
			expect(link.getAttribute('target')).toBe('_blank');
		}
		expect(screen.queryByRole('link', { name: /Wikipedia/ })).toBeNull();
	});
});

describe('FilmLinks row', () => {
	it('shows all three providers when there are three, and two and a count when there are more', () => {
		const { rerender } = render(<FilmLinks providers={{ flatrate: [1, 2, 3].map(id => provider(id, `P${id}`)) }} imdbId={null} wikidataId={null} tmdbId={593} />);
		const row = () => screen.getByRole('button', { name: /Links/ });
		expect(row().querySelectorAll('[title^="P"]')).toHaveLength(3);

		rerender(<FilmLinks providers={{ flatrate: [1, 2, 3, 4, 5].map(id => provider(id, `P${id}`)) }} imdbId={null} wikidataId={null} tmdbId={593} />);
		expect(row().querySelectorAll('[title^="P"]')).toHaveLength(2);
		expect(row().textContent).toContain('+3');
	});
});
