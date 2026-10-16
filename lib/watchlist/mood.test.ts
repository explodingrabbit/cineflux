import { describe, expect, it } from 'vitest';
import type { FilmTone } from '@/lib/tone';
import {
	matchesMoodFilter,
	isMoodFilterActive,
	pickedMoodAxisCount,
	isFullMoodMatch,
	moodMatchStrength,
	matchedMoodTags,
	pickedMoodLabels,
	EMPTY_MOOD_FILTER,
	MOOD_AXIS_LABELS,
	type MoodFilter,
} from './mood';
import type { WatchlistEntry } from './index';

const entry = (filmId: number, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt: '2026-01-01T00:00:00.000Z',
	...overrides,
});

describe('mood filter', () => {
	const tone: FilmTone = {
		energy: 2, impact: -2, world: 1, stimulus: -1, tone: 0, logic: 0, confidence: 'high',
	};

	const filterFor = (overrides: Partial<MoodFilter>): MoodFilter => ({ ...EMPTY_MOOD_FILTER, ...overrides });

	describe('isMoodFilterActive', () => {
		it('is false when nothing is picked', () => {
			expect(isMoodFilterActive(EMPTY_MOOD_FILTER)).toBe(false);
		});

		it('is true when any single axis is picked', () => {
			expect(isMoodFilterActive(filterFor({ impact: -1 }))).toBe(true);
		});
	});

	describe('pickedMoodLabels', () => {
		it('is empty for EMPTY_MOOD_FILTER', () => {
			expect(pickedMoodLabels(EMPTY_MOOD_FILTER)).toEqual([]);
		});

		it('returns the negative pole label for a negative pick', () => {
			expect(pickedMoodLabels(filterFor({ impact: -1 }))).toEqual([MOOD_AXIS_LABELS.impact.negative]);
		});

		it('returns the positive pole label for a positive pick', () => {
			expect(pickedMoodLabels(filterFor({ energy: 1 }))).toEqual([MOOD_AXIS_LABELS.energy.positive]);
		});

		it('returns one label per picked axis regardless of any entry', () => {
			const filter = filterFor({ energy: 1, impact: -1 });
			expect(pickedMoodLabels(filter)).toEqual([MOOD_AXIS_LABELS.energy.positive, MOOD_AXIS_LABELS.impact.negative]);
		});
	});

	describe('pickedMoodAxisCount', () => {
		it('is 0 for EMPTY_MOOD_FILTER', () => {
			expect(pickedMoodAxisCount(EMPTY_MOOD_FILTER)).toBe(0);
		});

		it('counts a single picked axis', () => {
			expect(pickedMoodAxisCount(filterFor({ impact: -1 }))).toBe(1);
		});

		it('counts multiple picked axes regardless of which pole is picked', () => {
			expect(pickedMoodAxisCount(filterFor({ energy: 1, impact: -1 }))).toBe(2);
		});
	});

	describe('isFullMoodMatch', () => {
		it('is true when no axis is picked, including for an unscored entry', () => {
			expect(isFullMoodMatch(entry(1), EMPTY_MOOD_FILTER)).toBe(true);
			expect(isFullMoodMatch(entry(1, { tone }), EMPTY_MOOD_FILTER)).toBe(true);
		});

		it('is true for a single picked axis the entry matches', () => {
			expect(isFullMoodMatch(entry(1, { tone }), filterFor({ impact: -1 }))).toBe(true);
		});

		it('is false for a single picked axis the entry misses', () => {
			expect(isFullMoodMatch(entry(1, { tone }), filterFor({ energy: -1 }))).toBe(false);
		});

		it('is true when the entry matches every one of 2+ picked axes', () => {
			// energy: 1 (fast paced) matches tone.energy=2; impact: -1 (bleak)
			// matches tone.impact=-2 — both picked axes hit.
			const filter = filterFor({ energy: 1, impact: -1 });
			expect(isFullMoodMatch(entry(1, { tone }), filter)).toBe(true);
		});

		it('is false when the entry matches only some of 2+ picked axes', () => {
			// energy: -1 is the wrong direction (tone.energy is +2); impact: -1
			// matches. matchesMoodFilter would still be true (OR), but this is
			// only a partial match.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(isFullMoodMatch(entry(1, { tone }), filter)).toBe(false);
		});

		it('is false when the entry matches none of 2+ picked axes', () => {
			// Unreachable via the UI — matchesMoodFilter already excludes such
			// entries upstream — but tested here for robustness in isolation.
			const filter = filterFor({ energy: -1, world: -1 }); // both wrong direction
			expect(isFullMoodMatch(entry(1, { tone }), filter)).toBe(false);
		});

		it('is false for a toneless entry once 2+ axes are picked', () => {
			expect(isFullMoodMatch(entry(1), filterFor({ energy: 1, impact: -1 }))).toBe(false);
		});
	});

	describe('matchesMoodFilter', () => {
		it('matches everything when no axis is picked, including an unscored entry', () => {
			expect(matchesMoodFilter(entry(1), EMPTY_MOOD_FILTER)).toBe(true);
			expect(matchesMoodFilter(entry(1, { tone }), EMPTY_MOOD_FILTER)).toBe(true);
		});

		it('excludes an unscored entry once any axis is picked', () => {
			expect(matchesMoodFilter(entry(1), filterFor({ impact: -1 }))).toBe(false);
		});

		it('requires a strict sign match on a picked axis', () => {
			const filter = filterFor({ energy: 1, impact: -1 }); // fast paced + bleak
			expect(matchesMoodFilter(entry(1, { tone }), filter)).toBe(true); // energy: 2, impact: -2

			const wrongDirection = filterFor({ energy: -1 }); // slow burn, but tone.energy is +2
			expect(matchesMoodFilter(entry(1, { tone }), wrongDirection)).toBe(false);
		});

		it('ORs picked axes together — matching just one is enough', () => {
			// energy: -1 (slow burn) is wrong direction (tone.energy is +2), but
			// impact: -1 (bleak) is correct (tone.impact is -2), so the entry
			// should still match overall.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(matchesMoodFilter(entry(1, { tone }), filter)).toBe(true);
		});

		it('treats a genuinely balanced (0) score as matching neither pole', () => {
			const filter = filterFor({ tone: 1 }); // tone axis is 0 (balanced) above
			expect(matchesMoodFilter(entry(1, { tone }), filter)).toBe(false);
			expect(matchesMoodFilter(entry(1, { tone }), filterFor({ tone: -1 }))).toBe(false);
		});
	});

	describe('moodMatchStrength', () => {
		it('is 0 when no axis is picked, regardless of tone', () => {
			expect(moodMatchStrength(entry(1, { tone }), EMPTY_MOOD_FILTER)).toBe(0);
		});

		it('is 0 for an unscored entry even when axes are picked', () => {
			expect(moodMatchStrength(entry(1), filterFor({ impact: -1 }))).toBe(0);
		});

		it('sums the magnitude of only the picked axes', () => {
			// impact: -2 (picked) + world: 1 (picked); energy: 2 is not picked, so
			// it must not contribute despite being the largest magnitude.
			const filter = filterFor({ impact: -1, world: 1 });
			expect(moodMatchStrength(entry(1, { tone }), filter)).toBe(3);
		});

		it('excludes a picked axis the entry misses, even though matchesMoodFilter still passes overall', () => {
			// energy: -1 (slow burn) is wrong direction (tone.energy is +2), so it
			// must not contribute; impact: -1 (bleak) is correct (tone.impact is
			// -2) and contributes its magnitude.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(moodMatchStrength(entry(1, { tone }), filter)).toBe(2);
		});

		it('ranks a stronger lean above a weaker one on the same picked axis', () => {
			const filter = filterFor({ energy: 1 });
			const strong = entry(1, { tone: { ...tone, energy: 2 } });
			const weak = entry(2, { tone: { ...tone, energy: 1 } });

			expect(moodMatchStrength(strong, filter)).toBeGreaterThan(moodMatchStrength(weak, filter));
		});
	});

	describe('matchedMoodTags', () => {
		it('is empty when no axis is picked', () => {
			expect(matchedMoodTags(entry(1, { tone }), EMPTY_MOOD_FILTER)).toEqual([]);
		});

		it('is empty for an unscored entry even when axes are picked', () => {
			expect(matchedMoodTags(entry(1), filterFor({ impact: -1 }))).toEqual([]);
		});

		it('returns the negative pole label for a matched negative pick', () => {
			expect(matchedMoodTags(entry(1, { tone }), filterFor({ impact: -1 })))
				.toEqual([{ axis: 'impact', pole: 'negative', label: MOOD_AXIS_LABELS.impact.negative, strength: 2 }]);
		});

		it('returns the positive pole label for a matched positive pick', () => {
			expect(matchedMoodTags(entry(1, { tone }), filterFor({ energy: 1 })))
				.toEqual([{ axis: 'energy', pole: 'positive', label: MOOD_AXIS_LABELS.energy.positive, strength: 2 }]);
		});

		it('excludes a picked axis the entry misses', () => {
			// energy: -1 (slow burn) is wrong direction (tone.energy is +2), so it
			// must not appear; impact: -1 (bleak) is correct and should.
			const filter = filterFor({ energy: -1, impact: -1 });
			expect(matchedMoodTags(entry(1, { tone }), filter))
				.toEqual([{ axis: 'impact', pole: 'negative', label: MOOD_AXIS_LABELS.impact.negative, strength: 2 }]);
		});

		it('orders multiple matches by descending strength', () => {
			// impact: -2 (picked, abs 2) should lead world: 1 (picked, abs 1).
			const filter = filterFor({ impact: -1, world: 1 });
			expect(matchedMoodTags(entry(1, { tone }), filter)).toEqual([
				{ axis: 'impact', pole: 'negative', label: MOOD_AXIS_LABELS.impact.negative, strength: 2 },
				{ axis: 'world', pole: 'positive', label: MOOD_AXIS_LABELS.world.positive, strength: 1 },
			]);
		});

		it('reports strength as the absolute value of a weaker (±1) lean', () => {
			// stimulus: -1 (picked) has abs 1, distinct from the ±2 axes above.
			const filter = filterFor({ stimulus: -1 });
			expect(matchedMoodTags(entry(1, { tone }), filter))
				.toEqual([{ axis: 'stimulus', pole: 'negative', label: MOOD_AXIS_LABELS.stimulus.negative, strength: 1 }]);
		});
	});
});
