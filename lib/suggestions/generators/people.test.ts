import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CrewMember, FilmDetails } from '@/lib/tmdb/film';
import type { PersonMovieCredit } from '@/lib/tmdb/person';

vi.mock('@/lib/tmdb/film', () => ({
	getFilmData: vi.fn(),
	getFilmDetails: vi.fn(),
}));
vi.mock('@/lib/tmdb/person', () => ({
	getPersonMovieCredits: vi.fn(),
}));
vi.mock('@/lib/cache/dynamodb', () => ({
	getCachedPersonFilmography: vi.fn(),
	putCachedPersonFilmography: vi.fn(),
}));

import { getFilmDetails } from '@/lib/tmdb/film';
import { getPersonMovieCredits } from '@/lib/tmdb/person';
import { getCachedPersonFilmography, putCachedPersonFilmography } from '@/lib/cache/dynamodb';
import {
	pickKeyPeople,
	curateFilmography,
	filterOutShortFilms,
	generatePeopleGroups,
	pickGroupFilms,
	rankByRelevance,
	FILMOGRAPHY_POOL_SIZE,
	MAX_FILMS_PER_GROUP,
	SHORT_FILM_MAX_MINUTES,
} from './people';

const mockedGetFilmDetails = vi.mocked(getFilmDetails);
const mockedGetPersonMovieCredits = vi.mocked(getPersonMovieCredits);
const mockedGetCachedPersonFilmography = vi.mocked(getCachedPersonFilmography);
const mockedPutCachedPersonFilmography = vi.mocked(putCachedPersonFilmography);

beforeEach(() => {
	mockedGetFilmDetails.mockReset();
	mockedGetPersonMovieCredits.mockReset();
	mockedGetCachedPersonFilmography.mockReset().mockResolvedValue(null);
	mockedPutCachedPersonFilmography.mockReset().mockResolvedValue(undefined);
});

const crewMember = (overrides: Partial<CrewMember> = {}): CrewMember => ({
	id: 1,
	name: 'Person',
	job: 'Director',
	department: 'Directing',
	profile_path: null,
	...overrides,
});

describe('pickKeyPeople', () => {
	it('collapses a writer-director to one person with both roles', () => {
		const crew = [
			crewMember({ id: 1, name: 'Ava', job: 'Director' }),
			crewMember({ id: 1, name: 'Ava', job: 'Screenplay' }),
		];
		expect(pickKeyPeople(crew)).toEqual([{ personId: 1, name: 'Ava', roles: ['director', 'writer'] }]);
	});

	it('caps people per role at 2', () => {
		const crew = [
			crewMember({ id: 1, name: 'A', job: 'Director' }),
			crewMember({ id: 2, name: 'B', job: 'Director' }),
			crewMember({ id: 3, name: 'C', job: 'Director' }),
		];
		expect(pickKeyPeople(crew).map(p => p.personId)).toEqual([1, 2]);
	});

	it('caps total groups at 6, dropping the lowest-priority people', () => {
		const crew = [
			crewMember({ id: 1, name: 'Dir1', job: 'Director' }),
			crewMember({ id: 2, name: 'Dir2', job: 'Director' }),
			crewMember({ id: 3, name: 'Writer1', job: 'Screenplay' }),
			crewMember({ id: 4, name: 'Writer2', job: 'Writer' }),
			crewMember({ id: 5, name: 'Cine1', job: 'Director of Photography' }),
			crewMember({ id: 6, name: 'Cine2', job: 'Director of Photography' }),
			crewMember({ id: 7, name: 'Composer1', job: 'Original Music Composer' }),
			crewMember({ id: 8, name: 'Composer2', job: 'Original Music Composer' }),
		];
		const result = pickKeyPeople(crew);
		expect(result).toHaveLength(6);
		expect(result.map(p => p.personId)).toEqual([1, 2, 3, 4, 5, 6]);
	});

	it('gives co-directors their own separate people', () => {
		const crew = [
			crewMember({ id: 1, name: 'A', job: 'Director' }),
			crewMember({ id: 2, name: 'B', job: 'Director' }),
		];
		expect(pickKeyPeople(crew)).toEqual([
			{ personId: 1, name: 'A', roles: ['director'] },
			{ personId: 2, name: 'B', roles: ['director'] },
		]);
	});

	it('dedupes duplicate crew entries for the same person', () => {
		const crew = [
			crewMember({ id: 1, name: 'A', job: 'Director' }),
			crewMember({ id: 1, name: 'A', job: 'Director' }),
			crewMember({ id: 2, name: 'B', job: 'Director' }),
		];
		// The duplicate must not itself count toward the per-role cap of 2.
		expect(pickKeyPeople(crew).map(p => p.personId)).toEqual([1, 2]);
	});
});

const personCredit = (overrides: Partial<PersonMovieCredit> = {}): PersonMovieCredit => ({
	id: 100,
	title: 'Other Film',
	release_date: '2019-01-01',
	poster_path: '/p.jpg',
	backdrop_path: '/b.jpg',
	vote_average: 7.5,
	vote_count: 1000,
	genre_ids: [18],
	adult: false,
	job: 'Director',
	...overrides,
});

const TODAY = new Date('2026-01-01T00:00:00.000Z');

describe('curateFilmography', () => {
	it('excludes the seed film', () => {
		const result = curateFilmography([personCredit({ id: 42 })], ['director'], { seedFilmId: 42, today: TODAY });
		expect(result).toEqual([]);
	});

	it('excludes a film with no release_date, or one released after today', () => {
		const noDate = personCredit({ id: 1, release_date: undefined });
		const future = personCredit({ id: 2, release_date: '2027-01-01' });
		const result = curateFilmography([noDate, future], ['director'], { seedFilmId: 0, today: TODAY });
		expect(result).toEqual([]);
	});

	it('excludes a film with no poster_path', () => {
		const result = curateFilmography(
			[personCredit({ id: 1, poster_path: null })],
			['director'],
			{ seedFilmId: 0, today: TODAY }
		);
		expect(result).toEqual([]);
	});

	it('excludes an adult film', () => {
		const result = curateFilmography(
			[personCredit({ id: 1, adult: true })],
			['director'],
			{ seedFilmId: 0, today: TODAY }
		);
		expect(result).toEqual([]);
	});

	it('excludes a TV movie (genre id 10770)', () => {
		const result = curateFilmography(
			[personCredit({ id: 1, genre_ids: [18, 10770] })],
			['director'],
			{ seedFilmId: 0, today: TODAY }
		);
		expect(result).toEqual([]);
	});

	it('ranks a well-attested 7.8 above a handful-of-votes 9.0', () => {
		const wellAttested = personCredit({ id: 1, title: 'Well Attested', vote_average: 7.8, vote_count: 5000 });
		const fewVotes = personCredit({ id: 2, title: 'Few Votes', vote_average: 9.0, vote_count: 10 });
		const result = curateFilmography([fewVotes, wellAttested], ['director'], { seedFilmId: 0, today: TODAY });
		expect(result.map(f => f.title)).toEqual(['Well Attested', 'Few Votes']);
	});

	it('caps the pool at FILMOGRAPHY_POOL_SIZE films, keeping the best-rated', () => {
		const credits = Array.from({ length: FILMOGRAPHY_POOL_SIZE + 2 }, (_, i) => personCredit({ id: i + 1, title: `Film ${i + 1}`, vote_count: 1000 - i }));
		const result = curateFilmography(credits, ['director'], { seedFilmId: 0, today: TODAY });
		expect(result).toHaveLength(FILMOGRAPHY_POOL_SIZE);
		expect(result.map(f => f.id)).not.toContain(FILMOGRAPHY_POOL_SIZE + 2);
	});

	it('collapses a dual-role film into one entry with a joined credit line', () => {
		const credits = [
			personCredit({ id: 1, job: 'Director' }),
			personCredit({ id: 1, job: 'Screenplay' }),
		];
		const result = curateFilmography(credits, ['director', 'writer'], { seedFilmId: 0, today: TODAY });
		expect(result).toHaveLength(1);
		expect(result[0].reason).toBe('Directed · Written');
	});

	it('returns the expected pool film shape, including genre ids', () => {
		const result = curateFilmography(
			[personCredit({ id: 7, title: 'Some Film', release_date: '2019-05-01', poster_path: '/p.jpg', backdrop_path: '/b.jpg', genre_ids: [18, 80] })],
			['director'],
			{ seedFilmId: 0, today: TODAY }
		);
		expect(result).toEqual([{
			title: 'Some Film',
			release_year: '2019',
			reason: 'Directed',
			id: 7,
			poster_path: '/p.jpg',
			backdrop_path: '/b.jpg',
			genre_ids: [18, 80],
		}]);
	});

	it('defaults missing genre ids to an empty list', () => {
		const result = curateFilmography(
			[personCredit({ id: 7, genre_ids: undefined })],
			['director'],
			{ seedFilmId: 0, today: TODAY }
		);
		expect(result[0].genre_ids).toEqual([]);
	});
});

const suggestionFilm = (id: number) => ({
	title: `Film ${id}`,
	release_year: '2020',
	reason: 'Directed',
	id,
	poster_path: '/p.jpg',
	backdrop_path: null,
	genre_ids: [18],
});

const poolFilm = (id: number, genreIds: number[]) => ({ ...suggestionFilm(id), genre_ids: genreIds });

describe('rankByRelevance', () => {
	it('puts the film with the most genre overlap first', () => {
		const pool = [poolFilm(1, [35]), poolFilm(2, [18, 80]), poolFilm(3, [18])];
		expect(rankByRelevance(pool, [18, 80]).map(f => f.id)).toEqual([2, 3, 1]);
	});

	it('scores an exact genre match above one with extra genres', () => {
		const pool = [poolFilm(1, [18, 80, 35]), poolFilm(2, [18, 80])];
		expect(rankByRelevance(pool, [18, 80]).map(f => f.id)).toEqual([2, 1]);
	});

	it('keeps the pool\'s rating order between films with equal overlap', () => {
		const pool = [poolFilm(1, [18]), poolFilm(2, [18]), poolFilm(3, [35])];
		expect(rankByRelevance(pool, [18]).map(f => f.id)).toEqual([1, 2, 3]);
	});

	it('leaves the rating order untouched when the viewed film has no genres', () => {
		const pool = [poolFilm(1, [35]), poolFilm(2, [18]), poolFilm(3, [])];
		expect(rankByRelevance(pool, []).map(f => f.id)).toEqual([1, 2, 3]);
	});

	it('does not mutate the pool it is given', () => {
		const pool = [poolFilm(1, [35]), poolFilm(2, [18])];
		rankByRelevance(pool, [18]);
		expect(pool.map(f => f.id)).toEqual([1, 2]);
	});
});

const DRAMA = { id: 18, name: 'Drama' };
const CRIME = { id: 80, name: 'Crime' };
const COMEDY = { id: 35, name: 'Comedy' };
const seedWith = (...genres: Array<{ id: number; name: string }>) => ({ title: 'Seed Film', genres });

describe('pickGroupFilms', () => {
	it('caps at MAX_FILMS_PER_GROUP', () => {
		const pool = Array.from({ length: MAX_FILMS_PER_GROUP + 3 }, (_, i) => poolFilm(i + 1, [18]));
		expect(pickGroupFilms(pool, seedWith(DRAMA))).toHaveLength(MAX_FILMS_PER_GROUP);
	});

	it('lets relevance decide which films make the cut, not just their order', () => {
		const lessRelevant = Array.from({ length: MAX_FILMS_PER_GROUP }, (_, i) => poolFilm(i + 1, [35]));
		const mostRelevant = [poolFilm(101, [18]), poolFilm(102, [18])];
		const picked = pickGroupFilms([...lessRelevant, ...mostRelevant], seedWith(DRAMA));
		expect(picked.slice(0, 2).map(f => f.id)).toEqual([101, 102]);
		expect(picked).toHaveLength(MAX_FILMS_PER_GROUP);
	});

	it('strips genre ids so they never reach a group', () => {
		const [film] = pickGroupFilms([suggestionFilm(1)], seedWith(DRAMA));
		expect(film).not.toHaveProperty('genre_ids');
		expect(film).toMatchObject({ id: 1, title: 'Film 1' });
	});

	describe('reason', () => {
		it('adds the one genre a film shares with the viewed film to its credit line', () => {
			const [film] = pickGroupFilms([poolFilm(1, [18, 35])], seedWith(DRAMA, CRIME));
			expect(film.reason).toBe('Directed · Shares Drama with Seed Film');
		});

		it('lists several shared genres in the viewed film\'s genre order', () => {
			const [film] = pickGroupFilms([poolFilm(1, [80, 18])], seedWith(DRAMA, CRIME));
			expect(film.reason).toBe('Directed · Shares Drama and Crime with Seed Film');
		});

		it('joins three shared genres with commas and a final "and"', () => {
			const [film] = pickGroupFilms([poolFilm(1, [18, 80, 35])], seedWith(DRAMA, CRIME, COMEDY));
			expect(film.reason).toBe('Directed · Shares Drama, Crime and Comedy with Seed Film');
		});

		it('keeps the credit line as it was stored, ahead of the genres', () => {
			const pooled = { ...poolFilm(1, [18]), reason: 'Directed · Written' };
			const [film] = pickGroupFilms([pooled], seedWith(DRAMA));
			expect(film.reason).toBe('Directed · Written · Shares Drama with Seed Film');
		});

		it('is just the credit line when no genre is shared', () => {
			const [film] = pickGroupFilms([poolFilm(1, [35])], seedWith(DRAMA));
			expect(film.reason).toBe('Directed');
		});

		it('is just the credit line when the viewed film has no genres', () => {
			const [film] = pickGroupFilms([poolFilm(1, [18])], seedWith());
			expect(film.reason).toBe('Directed');
		});

		it('does not alter the pooled film it was built from', () => {
			const pooled = poolFilm(1, [18]);
			pickGroupFilms([pooled], seedWith(DRAMA));
			expect(pooled.reason).toBe('Directed');
		});
	});
});

const filmDetails = (overrides: Partial<FilmDetails> = {}): FilmDetails => ({
	id: 1,
	title: '',
	overview: '',
	poster_path: null,
	backdrop_path: null,
	release_date: '2020-01-01',
	vote_average: 0,
	vote_count: 0,
	runtime: 100,
	genres: [],
	production_companies: [],
	spoken_languages: [],
	status: '',
	tagline: '',
	imdb_id: null,
	wikidata_id: null,
	belongs_to_collection: null,
	...overrides,
});

describe('filterOutShortFilms', () => {
	it('drops a film with runtime strictly between 0 and SHORT_FILM_MAX_MINUTES', async () => {
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: SHORT_FILM_MAX_MINUTES - 1 }));
		const result = await filterOutShortFilms([suggestionFilm(1)]);
		expect(result).toEqual([]);
	});

	it('keeps a film with runtime of 0 (TMDB\'s "unknown")', async () => {
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: 0 }));
		const result = await filterOutShortFilms([suggestionFilm(1)]);
		expect(result).toHaveLength(1);
	});

	it('keeps a film when the runtime lookup fails, rather than dropping it', async () => {
		mockedGetFilmDetails.mockRejectedValue(new Error('TMDB down'));
		const result = await filterOutShortFilms([suggestionFilm(1)]);
		expect(result).toHaveLength(1);
	});

	it('keeps a film at or above SHORT_FILM_MAX_MINUTES', async () => {
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: SHORT_FILM_MAX_MINUTES }));
		const result = await filterOutShortFilms([suggestionFilm(1)]);
		expect(result).toHaveLength(1);
	});

	it('does not backfill a replacement for a dropped short film', async () => {
		mockedGetFilmDetails.mockImplementation(async (filmId: string) => (
			filmId === '1' ? filmDetails({ runtime: 10 }) : filmDetails({ runtime: 100 })
		));
		const result = await filterOutShortFilms([suggestionFilm(1), suggestionFilm(2)]);
		expect(result.map(f => f.id)).toEqual([2]);
	});
});

describe('generatePeopleGroups', () => {
	const movie = filmDetails({ id: 999, title: 'Seed Film' });

	it('drops only the group for a person whose filmography fetch fails', async () => {
		const crew = [
			crewMember({ id: 1, name: 'Director A', job: 'Director' }),
			crewMember({ id: 2, name: 'Director B', job: 'Director' }),
		];
		mockedGetPersonMovieCredits.mockImplementation(async (personId: number) => {
			if (personId === 2) throw new Error('TMDB down');
			return { crew: [personCredit({ id: 10 }), personCredit({ id: 11 })] };
		});
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: 100 }));

		const groups = await generatePeopleGroups(movie, { cast: [], crew });

		expect(groups).toHaveLength(1);
		expect(groups[0]).toMatchObject({ category: 'people', personId: 1, title: 'Director A' });
	});

	it('drops a group with fewer than 2 curated films', async () => {
		const crew = [crewMember({ id: 1, name: 'Debut Director', job: 'Director' })];
		mockedGetPersonMovieCredits.mockResolvedValue({ crew: [personCredit({ id: 10 })] });
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: 100 }));

		const groups = await generatePeopleGroups(movie, { cast: [], crew });

		expect(groups).toEqual([]);
	});

	it('returns groups in role-priority order', async () => {
		const crew = [
			crewMember({ id: 1, name: 'The Director', job: 'Director' }),
			crewMember({ id: 2, name: 'The Writer', job: 'Screenplay' }),
			crewMember({ id: 3, name: 'The Composer', job: 'Original Music Composer' }),
		];
		// Each person's own filmography needs credits under their own job,
		// or curateFilmography (correctly) finds nothing to match against.
		const jobByPersonId: Record<number, string> = { 1: 'Director', 2: 'Screenplay', 3: 'Original Music Composer' };
		mockedGetPersonMovieCredits.mockImplementation(async (personId: number) => ({
			crew: [
				personCredit({ id: personId * 100 + 10, job: jobByPersonId[personId] }),
				personCredit({ id: personId * 100 + 11, job: jobByPersonId[personId] }),
			],
		}));
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: 100 }));

		const groups = await generatePeopleGroups(movie, { cast: [], crew });

		expect(groups.map(g => g.title)).toEqual(['The Director', 'The Writer', 'The Composer']);
	});

	it('orders each group by relevance to the viewed film', async () => {
		const crime = filmDetails({ id: 999, title: 'Seed Film', genres: [{ id: 80, name: 'Crime' }] });
		const crew = [crewMember({ id: 1, name: 'Director A', job: 'Director' })];
		mockedGetPersonMovieCredits.mockResolvedValue({
			crew: [
				personCredit({ id: 10, genre_ids: [35] }),
				personCredit({ id: 11, genre_ids: [80] }),
			],
		});
		mockedGetFilmDetails.mockResolvedValue(filmDetails({ runtime: 100 }));

		const groups = await generatePeopleGroups(crime, { cast: [], crew });

		expect(groups[0].films.map(f => f.id)).toEqual([11, 10]);
		expect(groups[0].films.map(f => f.reason)).toEqual([
			'Directed · Shares Crime with Seed Film',
			'Directed',
		]);
	});

	it('ranks a cached pool against each viewed film, so two films share one person\'s pool', async () => {
		const crew = [crewMember({ id: 1, name: 'Shared Cinematographer', job: 'Director of Photography' })];
		mockedGetCachedPersonFilmography.mockResolvedValue([poolFilm(10, [35]), poolFilm(11, [80])]);

		const crime = filmDetails({ id: 999, title: 'Crime Film', genres: [{ id: 80, name: 'Crime' }] });
		const comedy = filmDetails({ id: 998, title: 'Comedy Film', genres: [{ id: 35, name: 'Comedy' }] });
		const [crimeGroup] = await generatePeopleGroups(crime, { cast: [], crew });
		const [comedyGroup] = await generatePeopleGroups(comedy, { cast: [], crew });

		expect(crimeGroup.films.map(f => f.id)).toEqual([11, 10]);
		expect(comedyGroup.films.map(f => f.id)).toEqual([10, 11]);
		expect(mockedGetPersonMovieCredits).not.toHaveBeenCalled();
	});

	it('reuses a cached filmography without calling TMDB for that person', async () => {
		const crew = [crewMember({ id: 1, name: 'Cached Director', job: 'Director' })];
		mockedGetCachedPersonFilmography.mockResolvedValue([suggestionFilm(10), suggestionFilm(11)]);

		const groups = await generatePeopleGroups(movie, { cast: [], crew });

		expect(mockedGetPersonMovieCredits).not.toHaveBeenCalled();
		expect(groups).toHaveLength(1);
	});
});
