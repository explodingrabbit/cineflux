import { describe, expect, it } from 'vitest';
import { isMatchRankingActive, NO_FILTERS } from './filters';
import { EMPTY_MOOD_FILTER } from './mood';

describe('isMatchRankingActive', () => {
	it('is false when no filter is set', () => {
		expect(isMatchRankingActive(NO_FILTERS)).toBe(false);
	});

	it('is true for a mood pick', () => {
		const mood = { ...EMPTY_MOOD_FILTER, energy: -1 as const };
		expect(isMatchRankingActive({ ...NO_FILTERS, mood })).toBe(true);
	});

	it('is true for a genre pick', () => {
		expect(isMatchRankingActive({ ...NO_FILTERS, genre: ['Drama'] })).toBe(true);
	});

	it('is false for a watch provider pick alone, which only passes or fails films', () => {
		expect(isMatchRankingActive({ ...NO_FILTERS, provider: { enabled: true, ids: [8] } })).toBe(false);
	});
});
