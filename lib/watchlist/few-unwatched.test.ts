import { describe, expect, it } from 'vitest';
import { FEW_UNWATCHED_MAX, hasFewUnwatched } from './few-unwatched';
import type { WatchlistEntry } from './index';

const list = (unwatched: number, watched = 0): WatchlistEntry[] =>
	Array.from({ length: unwatched + watched }, (_, i) => ({
		filmId: i + 1,
		title: `Film ${i + 1}`,
		year: null,
		posterPath: null,
		addedAt: '2026-01-01T00:00:00.000Z',
		...(i >= unwatched && { watchedAt: '2026-01-02T00:00:00.000Z' }),
	}));

describe('hasFewUnwatched', () => {
	it('is false for an empty list', () => {
		expect(hasFewUnwatched(list(0))).toBe(false);
	});

	it('is true from one unwatched film up to the threshold', () => {
		expect(hasFewUnwatched(list(1))).toBe(true);
		expect(hasFewUnwatched(list(FEW_UNWATCHED_MAX))).toBe(true);
	});

	it('is false past the threshold', () => {
		expect(hasFewUnwatched(list(FEW_UNWATCHED_MAX + 1))).toBe(false);
	});

	it('ignores watched films, however many', () => {
		expect(hasFewUnwatched(list(3, 17))).toBe(true);
		expect(hasFewUnwatched(list(FEW_UNWATCHED_MAX + 1, 2))).toBe(false);
	});

	it('is true for a list that is all watched', () => {
		expect(hasFewUnwatched(list(0, 4))).toBe(true);
	});
});
