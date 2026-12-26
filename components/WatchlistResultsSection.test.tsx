import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { UpvotesByFilm, UpvotesState } from '@/lib/hooks/useUpvotes';
import { NO_FILTERS, type WatchlistEntry } from '@/lib/watchlist';
import WatchlistResultsSection from './WatchlistResultsSection';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }) }));

const entry = (filmId: number): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: 2000,
	posterPath: null,
	addedAt: `2026-01-${String(filmId).padStart(2, '0')}T00:00:00.000Z`,
});

const FILMS = Array.from({ length: 14 }, (_, i) => entry(i + 1));

const state = (upvotes: UpvotesByFilm, loadedUpvotes: UpvotesByFilm = upvotes): UpvotesState => ({
	upvotes,
	loadedUpvotes,
	addUpvote: vi.fn(async () => {}),
	toggleUpvote: vi.fn(async () => {}),
	failedFilmId: null,
});

type Props = { upvotes?: UpvotesState; groupByUpvotesByDefault?: boolean; films?: WatchlistEntry[] };

const ui = ({ upvotes, groupByUpvotesByDefault, films = FILMS }: Props) => (
	<WatchlistResultsSection
		watchlist={films}
		filters={NO_FILTERS}
		queueBeforeSearch={films}
		unscoredQueue={[]}
		onStatusChange={() => {}}
		upvotes={upvotes}
		groupByUpvotesByDefault={groupByUpvotesByDefault}
	/>
);

// Every card's film ID, in order, within `container`.
const filmIds = (container: HTMLElement = document.body) =>
	within(container).queryAllByRole('link').map(link => Number(link.getAttribute('aria-label')?.replace('Film ', '')));

const groupToggle = () => screen.queryByRole('button', { name: 'Upvoted first' });
const section = (name: RegExp) => screen.getByRole('region', { name });

beforeEach(() => {
	window.history.replaceState(null, '');
});

afterEach(() => {
	cleanup();
});

describe('WatchlistResultsSection grouping by upvotes', () => {
	it('has no toggle without upvotes, or while nothing is upvoted', () => {
		const { rerender } = render(ui({}));
		expect(groupToggle()).toBeNull();

		rerender(ui({ upvotes: state({}) }));
		expect(groupToggle()).toBeNull();
	});

	it('is off by default, leaving the order as sorted', () => {
		render(ui({ upvotes: state({ 3: { count: 2, mine: false } }) }));

		expect(groupToggle()?.getAttribute('aria-pressed')).toBe('false');
		expect(filmIds()).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
		expect(screen.queryByRole('heading', { name: /Upvoted/ })).toBeNull();
	});

	it('puts the most-upvoted films first under Upvoted, before the 10-film limit, with the rest under No upvotes yet', () => {
		render(ui({
			upvotes: state({ 2: { count: 1, mine: false }, 3: { count: 3, mine: true }, 9: { count: 1, mine: false } }),
			groupByUpvotesByDefault: true,
		}));

		expect(groupToggle()?.getAttribute('aria-pressed')).toBe('true');
		expect(filmIds(section(/Upvoted/))).toEqual([3, 9, 2]);
		expect(filmIds(section(/No upvotes yet/))).toEqual([14, 13, 12, 11, 10, 8, 7]);
		expect(screen.getByRole('heading', { name: 'Upvoted 3' })).toBeTruthy();
		expect(screen.getByRole('heading', { name: 'No upvotes yet 11' })).toBeTruthy();
		expect(screen.getByText('Showing 10 of 14')).toBeTruthy();
		expect(screen.getByText('14 of 14 films')).toBeTruthy();
	});

	it('turns grouping on and off from the toggle', () => {
		render(ui({ upvotes: state({ 3: { count: 1, mine: true } }) }));

		act(() => {
			fireEvent.click(groupToggle()!);
		});
		expect(filmIds()[0]).toBe(3);

		act(() => {
			fireEvent.click(groupToggle()!);
		});
		expect(filmIds()[0]).toBe(14);
	});

	it('leaves out the headings when every film, or none, is upvoted', () => {
		const films = FILMS.slice(0, 2);
		const { rerender } = render(ui({
			films,
			upvotes: state({ 1: { count: 1, mine: false }, 2: { count: 2, mine: false } }),
			groupByUpvotesByDefault: true,
		}));
		expect(filmIds()).toEqual([2, 1]);
		expect(screen.queryByRole('heading')).toBeNull();

		rerender(ui({ films, upvotes: state({}), groupByUpvotesByDefault: true }));
		expect(screen.queryByRole('heading')).toBeNull();
	});

	it('keeps a film in place when its upvotes change, until the sort changes', () => {
		const loaded = { 3: { count: 1, mine: false } };
		const { rerender } = render(ui({ upvotes: state(loaded), groupByUpvotesByDefault: true }));
		expect(filmIds(section(/Upvoted/))).toEqual([3]);

		rerender(ui({ upvotes: state({ 3: { count: 1, mine: false }, 8: { count: 1, mine: true } }, loaded), groupByUpvotesByDefault: true }));
		expect(filmIds(section(/Upvoted/))).toEqual([3]);
		expect(screen.getByRole('button', { name: 'Upvote Film 8, 1 upvote' }).getAttribute('aria-pressed')).toBe('true');

		act(() => {
			fireEvent.click(screen.getByRole('button', { name: /Recently added/ }));
		});
		act(() => {
			fireEvent.click(screen.getByRole('menuitemradio', { name: 'Title A–Z' }));
		});
		expect(filmIds(section(/Upvoted/))).toEqual([3, 8]);
	});

	it('regroups when the upvotes load', () => {
		const { rerender } = render(ui({ upvotes: state({}), groupByUpvotesByDefault: true }));
		expect(screen.queryByRole('heading')).toBeNull();

		rerender(ui({ upvotes: state({ 5: { count: 2, mine: false } }), groupByUpvotesByDefault: true }));
		expect(filmIds(section(/Upvoted/))).toEqual([5]);
	});

	it('remembers the choice on the page\'s history entry', () => {
		render(ui({ upvotes: state({ 3: { count: 1, mine: true } }) }));

		act(() => {
			fireEvent.click(groupToggle()!);
		});
		cleanup();
		render(ui({ upvotes: state({ 3: { count: 1, mine: true } }) }));

		expect(groupToggle()?.getAttribute('aria-pressed')).toBe('true');
	});
});
