import { describe, expect, it } from 'vitest';
import { describeFilmTone, MOOD_AXIS_LABELS, type FilmTone } from './index';

describe('describeFilmTone', () => {
	const tone: FilmTone = {
		energy: 2, impact: -2, world: 1, stimulus: -1, tone: 0, logic: 0, confidence: 'high',
	};

	it('returns every nonzero axis, strongest first, omitting balanced (0) axes', () => {
		// tone and logic are both 0 here and must not appear.
		expect(describeFilmTone(tone)).toEqual([
			{ axis: 'energy', pole: 'positive', label: MOOD_AXIS_LABELS.energy.positive, strength: 2 },
			{ axis: 'impact', pole: 'negative', label: MOOD_AXIS_LABELS.impact.negative, strength: 2 },
			{ axis: 'world', pole: 'positive', label: MOOD_AXIS_LABELS.world.positive, strength: 1 },
			{ axis: 'stimulus', pole: 'negative', label: MOOD_AXIS_LABELS.stimulus.negative, strength: 1 },
		]);
	});

	it('is empty for a fully balanced tone', () => {
		const balanced: FilmTone = { energy: 0, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' };
		expect(describeFilmTone(balanced)).toEqual([]);
	});

	it('picks the negative pole label for a negative score', () => {
		const oneAxis: FilmTone = { energy: 0, impact: -1, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' };
		expect(describeFilmTone(oneAxis)).toEqual([{ axis: 'impact', pole: 'negative', label: MOOD_AXIS_LABELS.impact.negative, strength: 1 }]);
	});

	it('picks the positive pole label for a positive score', () => {
		const oneAxis: FilmTone = { energy: 1, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' };
		expect(describeFilmTone(oneAxis)).toEqual([{ axis: 'energy', pole: 'positive', label: MOOD_AXIS_LABELS.energy.positive, strength: 1 }]);
	});
});
