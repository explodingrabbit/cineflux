import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { FilmDetails } from '@/lib/tmdb/film';
import { useFilmDetails } from '@/lib/hooks/useFilmDetails';
import FilmPreview from './FilmPreview';

vi.mock('@/lib/hooks/useFilmDetails', async importOriginal => ({
	...(await importOriginal<typeof import('@/lib/hooks/useFilmDetails')>()),
	useFilmDetails: vi.fn(),
}));

const FILM = { id: 593, title: 'Solaris', year: 1972, posterPath: '/solaris.jpg' };

const DETAILS = {
	id: 593,
	title: 'Solaris',
	overview: 'A psychologist is sent to a space station.',
	tagline: '',
	poster_path: '/solaris.jpg',
	release_date: '1972-03-20',
	vote_average: 7.7,
	vote_count: 1982,
	runtime: 167,
	genres: [{ id: 18, name: 'Drama' }],
	imdb_id: 'tt0069293',
	wikidata_id: null,
} as unknown as FilmDetails;

type DetailsState = ReturnType<typeof useFilmDetails>;

const detailsState = (overrides: Partial<DetailsState> = {}): DetailsState => ({
	film: null,
	directors: [],
	isLoading: true,
	error: null,
	region: 'AU',
	watchProviders: undefined,
	tone: null,
	...overrides,
});

beforeEach(() => {
	vi.mocked(useFilmDetails).mockReturnValue(detailsState());
});

afterEach(() => {
	cleanup();
	vi.resetAllMocks();
});

const renderPreview = (props: Partial<Parameters<typeof FilmPreview>[0]> = {}) => {
	const onStatusChange = vi.fn();
	render(<FilmPreview film={FILM} status={undefined} onStatusChange={onStatusChange} onClose={() => {}} {...props} />);
	return onStatusChange;
};

describe('FilmPreview', () => {
	it('shows what the card knows before the details load', () => {
		renderPreview();

		expect(screen.getByRole('heading', { level: 2 }).textContent).toContain('Solaris');
		expect(screen.getByText('1972')).toBeTruthy();
		expect(screen.getByRole('button', { name: /Add to watchlist/ })).toBeTruthy();
		expect(screen.getByRole('link', { name: /More like this/ }).getAttribute('href')).toBe('/film/593-solaris');
	});

	it('shows the reason only when there is one', () => {
		renderPreview({ film: { ...FILM, reason: 'Psychological voyage into memory and guilt.' } });
		expect(screen.getByText('Psychological voyage into memory and guilt.')).toBeTruthy();

		cleanup();
		renderPreview();
		expect(screen.queryByText(/why this film/i)).toBeNull();
	});

	it('keeps "More like this" when the details fail to load', () => {
		vi.mocked(useFilmDetails).mockReturnValue(detailsState({ isLoading: false, error: 'Failed to fetch film details' }));
		renderPreview();

		expect(screen.getByText('Couldn’t load the details.')).toBeTruthy();
		expect(screen.getByRole('link', { name: /More like this/ })).toBeTruthy();
	});

	it('hands over the film\'s full entry with a status change once its details have loaded', () => {
		vi.mocked(useFilmDetails).mockReturnValue(detailsState({ film: DETAILS, isLoading: false }));
		const onStatusChange = renderPreview();

		fireEvent.click(screen.getByRole('button', { name: /Add to watchlist/ }));

		expect(onStatusChange).toHaveBeenCalledExactlyOnceWith('toWatch', expect.objectContaining({ filmId: 593, runtime: 167, genres: ['Drama'] }));
	});

	it('hands over no entry while the details load', () => {
		const onStatusChange = renderPreview();

		fireEvent.click(screen.getByRole('button', { name: /Add to watchlist/ }));

		expect(onStatusChange).toHaveBeenCalledExactlyOnceWith('toWatch', undefined);
	});

	it('offers an upvote only when given one', () => {
		renderPreview();
		expect(screen.queryByRole('button', { name: /Upvote/ })).toBeNull();

		cleanup();
		const onToggle = vi.fn();
		renderPreview({ upvote: { count: 0, mine: false, onToggle } });
		fireEvent.click(screen.getByRole('button', { name: 'Upvote' }));
		expect(onToggle).toHaveBeenCalledOnce();
	});
});
