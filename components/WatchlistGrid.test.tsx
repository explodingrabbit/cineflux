import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { UpvotesState } from '@/lib/hooks/useUpvotes';
import type { WatchlistEntry } from '@/lib/watchlist';
import WatchlistGrid from './WatchlistGrid';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), prefetch: vi.fn() }) }));

afterEach(() => {
	cleanup();
});

const entry = (filmId: number, title: string): WatchlistEntry => ({
	filmId,
	title,
	year: 1979,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
});

const upvoteState = (extra: Partial<UpvotesState> = {}): UpvotesState => ({
	upvotes: { 1: { count: 3, mine: true } },
	loadedUpvotes: {},
	canUpvote: true,
	toggleUpvote: vi.fn(async () => {}),
	failedFilmId: null,
	...extra,
});

describe('WatchlistGrid upvotes', () => {
	it('shows no upvote controls when not given upvotes', () => {
		render(<WatchlistGrid entries={[entry(1, 'Stalker')]} onStatusChange={() => {}} />);

		expect(screen.queryByRole('button', { name: /^Upvote/ })).toBeNull();
	});

	it('puts the upvote toggle, the poster link and the corner control in three separate tab stops', () => {
		render(<WatchlistGrid entries={[entry(1, 'Stalker')]} onStatusChange={() => {}} upvotes={upvoteState()} />);

		const card = screen.getByRole('link', { name: 'Stalker' }).parentElement!;
		const tabStops = [...card.querySelectorAll('a, button')].map(element => element.getAttribute('aria-label'));
		expect(tabStops).toEqual(['Stalker', 'Upvote Stalker, 3 upvotes', 'Mark Stalker as watched']);
	});

	it('toggles the card\'s own film without opening it', () => {
		const state = upvoteState();
		const onStatusChange = vi.fn();
		render(<WatchlistGrid entries={[entry(1, 'Stalker'), entry(2, 'Heat')]} onStatusChange={onStatusChange} upvotes={state} />);

		fireEvent.click(screen.getByRole('button', { name: 'Upvote Heat' }));

		expect(state.toggleUpvote).toHaveBeenCalledWith(2);
		expect(onStatusChange).not.toHaveBeenCalled();
	});

	it('shows counts as static indicators when the viewer can\'t upvote', () => {
		render(
			<WatchlistGrid
				entries={[entry(1, 'Stalker'), entry(2, 'Heat')]}
				onStatusChange={() => {}}
				upvotes={upvoteState({ canUpvote: false, upvotes: { 1: { count: 3, mine: false } } })}
			/>
		);

		expect(screen.queryByRole('button', { name: /^Upvote/ })).toBeNull();
		expect(screen.getByRole('img', { name: 'Stalker, 3 upvotes' })).toBeTruthy();
		expect(screen.queryByRole('img', { name: /^Heat, / })).toBeNull();
	});

	it('describes a film\'s toggle with the error when its save failed', () => {
		render(
			<WatchlistGrid
				entries={[entry(1, 'Stalker'), entry(2, 'Heat')]}
				onStatusChange={() => {}}
				upvotes={upvoteState({ failedFilmId: 2 })}
			/>
		);

		expect(screen.getByRole('button', { name: 'Upvote Heat' }).getAttribute('aria-describedby')).not.toBeNull();
		expect(screen.getByRole('button', { name: 'Upvote Stalker, 3 upvotes' }).getAttribute('aria-describedby')).toBeNull();
	});
});
