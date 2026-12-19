import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { EMPTY_GENRE_FILTER, EMPTY_MOOD_FILTER, moodPoleCounts, NO_FILTERS, type WatchlistFilters } from '@/lib/watchlist';
import WatchlistFilterBar from './WatchlistFilterBar';

afterEach(() => {
	cleanup();
});

const filters: WatchlistFilters = {
	mood: { ...EMPTY_MOOD_FILTER, energy: 1 },
	genre: ['Horror', 'Comedy'],
	provider: { enabled: true, ids: [8] },
};
const moodCounts = moodPoleCounts([]);
const providerCounts = [{ id: 8, name: 'Netflix', logoPath: null, kind: 'flatrate' as const, count: 3 }];

const renderBar = (onFiltersChange = vi.fn()) => {
	render(
		<WatchlistFilterBar
			filters={filters}
			onFiltersChange={onFiltersChange}
			moodCounts={moodCounts}
			providerCounts={providerCounts}
			onOpenFilters={() => {}}
		/>
	);
	return onFiltersChange;
};

describe('WatchlistFilterBar', () => {
	it('summarises each active filter in a pill, in mood, genre, provider order', () => {
		renderBar();

		const pillTexts = screen
			.getAllByRole('button', { name: /^Clear .* filter$/ })
			.map(clearButton => clearButton.previousElementSibling?.textContent);
		expect(pillTexts).toEqual(['MoodFast paced', 'GenreHorror · Comedy', 'Watch providersNetflix']);
	});

	it('opens the filters dialog at the section of the pill clicked', () => {
		const onOpenFilters = vi.fn();
		render(
			<WatchlistFilterBar
				filters={filters}
				onFiltersChange={vi.fn()}
				moodCounts={moodCounts}
				providerCounts={providerCounts}
				onOpenFilters={onOpenFilters}
			/>
		);

		for (const label of ['Mood', 'Genre', 'Watch providers']) {
			const pill = screen.getByRole('button', { name: `Clear ${label} filter` }).previousElementSibling;
			fireEvent.click(pill as Element);
		}
		fireEvent.click(screen.getByRole('button', { name: 'Filter by genre/watch provider' }));

		expect(onOpenFilters.mock.calls).toEqual([['mood'], ['genre'], ['providers'], ['genre']]);
	});

	it('shows no pills with no active filter', () => {
		render(
			<WatchlistFilterBar
				filters={NO_FILTERS}
				onFiltersChange={vi.fn()}
				moodCounts={moodCounts}
				providerCounts={providerCounts}
				onOpenFilters={() => {}}
			/>
		);

		expect(screen.queryAllByRole('button', { name: /^Clear .* filter$/ })).toEqual([]);
	});

	it('clears one filter from its pill, keeping provider picks when switching providers off', () => {
		const onFiltersChange = renderBar();

		fireEvent.click(screen.getByRole('button', { name: 'Clear Mood filter' }));
		fireEvent.click(screen.getByRole('button', { name: 'Clear Genre filter' }));
		fireEvent.click(screen.getByRole('button', { name: 'Clear Watch providers filter' }));

		expect(onFiltersChange.mock.calls).toEqual([
			[{ mood: EMPTY_MOOD_FILTER }],
			[{ genre: EMPTY_GENRE_FILTER }],
			[{ provider: { enabled: false, ids: [8] } }],
		]);
	});

	it('clears every filter at once, keeping provider picks', () => {
		const onFiltersChange = renderBar();

		fireEvent.click(screen.getByRole('button', { name: /^Clear$/ }));

		expect(onFiltersChange).toHaveBeenCalledWith({
			mood: EMPTY_MOOD_FILTER,
			genre: EMPTY_GENRE_FILTER,
			provider: { enabled: false, ids: [8] },
		});
	});
});
