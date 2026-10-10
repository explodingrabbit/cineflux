import { describe, expect, it } from 'vitest';
import type { RawRecommendation } from '@/lib/tmdb/recommendations';
import { curateRecommendations } from './recommendations';
import { TV_MOVIE_GENRE_ID } from './tmdb-ranking';

const today = new Date('2026-10-09T00:00:00.000Z');

const raw = (id: number, overrides: Partial<RawRecommendation> = {}): RawRecommendation => ({
	id,
	title: `Film ${id}`,
	release_date: '2001-05-06',
	poster_path: `/poster-${id}.jpg`,
	vote_average: 7,
	vote_count: 1000,
	genre_ids: [18],
	adult: false,
	...overrides,
});

describe('curateRecommendations', () => {
	it('drops ineligible entries', () => {
		const result = curateRecommendations([
			raw(1),
			raw(99),
			raw(2, { adult: true }),
			raw(3, { title: undefined }),
			raw(4, { poster_path: null }),
			raw(5, { release_date: '2027-01-01' }),
			raw(6, { release_date: undefined }),
			raw(7, { genre_ids: [TV_MOVIE_GENRE_ID] }),
			raw(8),
		], { seedFilmId: 99, today });

		expect(result.map(film => film.id)).toEqual([1, 8]);
	});

	it("keeps TMDB's order rather than re-sorting", () => {
		const result = curateRecommendations([
			raw(1, { vote_average: 5 }),
			raw(2, { vote_average: 9 }),
		], { seedFilmId: 99, today });

		expect(result.map(film => film.id)).toEqual([1, 2]);
	});

	it('maps to RecommendedFilm with a release year', () => {
		const [film] = curateRecommendations([raw(1)], { seedFilmId: 99, today });

		expect(film).toEqual({
			id: 1,
			title: 'Film 1',
			release_year: '2001',
			poster_path: '/poster-1.jpg',
			vote_average: 7,
			vote_count: 1000,
		});
	});
});
