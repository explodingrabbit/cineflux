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
	toggleUpvote: vi.fn(async () => {}),
	addUpvote: vi.fn(async () => {}),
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

	it('gives every card a toggle, showing its count, whoever is viewing', () => {
		render(
			<WatchlistGrid
				entries={[entry(1, 'Stalker'), entry(2, 'Heat')]}
				onStatusChange={() => {}}
				upvotes={upvoteState({ upvotes: { 1: { count: 3, mine: false } } })}
			/>
		);

		expect(screen.getByRole('button', { name: 'Upvote Stalker, 3 upvotes', pressed: false })).toBeTruthy();
		expect(screen.getByRole('button', { name: 'Upvote Heat', pressed: false })).toBeTruthy();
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

describe('WatchlistGrid previews', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
	});

	const renderGrid = (extra: Partial<Parameters<typeof WatchlistGrid>[0]> = {}) => {
		// The details' requests, which these tests don't wait for.
		vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
		return render(<WatchlistGrid entries={[entry(1, 'Stalker'), entry(2, 'Heat')]} onStatusChange={() => {}} {...extra} />);
	};

	const previewTitle = () => document.querySelector('dialog[open] h2')?.textContent ?? null;

	it('previews the film on a plain click, in place of following the link', () => {
		renderGrid();

		const followed = fireEvent.click(screen.getByRole('link', { name: 'Heat' }));

		expect(followed).toBe(false);
		expect(previewTitle()).toContain('Heat');
	});

	it.each([
		['Ctrl', { ctrlKey: true }],
		['Cmd', { metaKey: true }],
		['Shift', { shiftKey: true }],
	])('leaves a %s click to the link', (_, modifiers) => {
		renderGrid();

		const followed = fireEvent.click(screen.getByRole('link', { name: 'Heat' }), modifiers);

		expect(followed).toBe(true);
		expect(previewTitle()).toBeNull();
	});

	it('offers the card\'s upvote in its preview, and none without upvotes', () => {
		renderGrid({ upvotes: upvoteState() });
		fireEvent.click(screen.getByRole('link', { name: 'Stalker' }));
		expect(document.querySelector('dialog[open]')?.querySelector('[aria-label="Upvoted, 3 upvotes"]')).not.toBeNull();

		cleanup();
		renderGrid();
		fireEvent.click(screen.getByRole('link', { name: 'Stalker' }));
		expect(document.querySelector('dialog[open]')?.textContent).not.toMatch(/Upvote/);
	});

	it('closes the preview when its film leaves the grid', () => {
		const { rerender } = renderGrid();
		fireEvent.click(screen.getByRole('link', { name: 'Heat' }));

		rerender(<WatchlistGrid entries={[entry(1, 'Stalker')]} onStatusChange={() => {}} />);

		expect(previewTitle()).toBeNull();
	});
});
