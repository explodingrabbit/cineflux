import { describe, expect, it } from 'vitest';
import { getEyebrowLabel, type SuggestionGroup } from './types';

describe('getEyebrowLabel', () => {
	it('returns the fixed label for a thematic group, unchanged', () => {
		const group: SuggestionGroup = { category: 'thematic', dimension: 'plot', title: 'x', explanation: 'x', films: [] };
		expect(getEyebrowLabel(group)).toBe('Plot');
	});

	it('returns the fixed label for a lineage group, unchanged', () => {
		const group: SuggestionGroup = { category: 'lineage', relationship: 'direct_source', title: 'x', explanation: 'x', films: [] };
		expect(getEyebrowLabel(group)).toBe('Based on');
	});

	it('returns the single role label for a person with one role', () => {
		const group: SuggestionGroup = {
			category: 'people', role: 'director', roles: ['director'], personId: 1, title: 'x', explanation: 'x', films: [],
		};
		expect(getEyebrowLabel(group)).toBe('Director');
	});

	it('joins two roles with "&", lowercasing the second', () => {
		const group: SuggestionGroup = {
			category: 'people', role: 'director', roles: ['director', 'writer'], personId: 1, title: 'x', explanation: 'x', films: [],
		};
		expect(getEyebrowLabel(group)).toBe('Director & writer');
	});

	it('joins three roles with commas and a final "&"', () => {
		const group: SuggestionGroup = {
			category: 'people', role: 'director', roles: ['director', 'writer', 'composer'], personId: 1, title: 'x', explanation: 'x', films: [],
		};
		expect(getEyebrowLabel(group)).toBe('Director, writer & composer');
	});

	it('joins all four roles', () => {
		const group: SuggestionGroup = {
			category: 'people',
			role: 'director',
			roles: ['director', 'writer', 'cinematographer', 'composer'],
			personId: 1,
			title: 'x',
			explanation: 'x',
			films: [],
		};
		expect(getEyebrowLabel(group)).toBe('Director, writer, cinematographer & composer');
	});
});
