import { describe, expect, it } from 'vitest';
import type { Credits, FilmDetails } from '@/lib/tmdb/film';
import { filmJsonLd, filmMetadata } from './film-metadata';

const film = (overrides: Partial<FilmDetails> = {}): FilmDetails => ({
	id: 496243,
	title: 'Parasite',
	overview: 'A poor family schemes to become employed by a wealthy one.',
	poster_path: '/poster.jpg',
	backdrop_path: '/backdrop.jpg',
	release_date: '2019-05-30',
	vote_average: 8.5,
	vote_count: 20000,
	runtime: 133,
	genres: [{ id: 35, name: 'Comedy' }, { id: 18, name: 'Drama' }],
	production_companies: [],
	spoken_languages: [],
	status: 'Released',
	tagline: 'Act like you own the place.',
	imdb_id: 'tt6751668',
	wikidata_id: 'Q61448040',
	belongs_to_collection: null,
	...overrides,
});

const credits: Credits = {
	cast: [],
	crew: [
		{ id: 1, name: 'Bong Joon Ho', job: 'Director', department: 'Directing', profile_path: null },
		{ id: 2, name: 'Hong Kyung-pyo', job: 'Director of Photography', department: 'Camera', profile_path: null },
	],
};

describe('filmMetadata', () => {
	it('titles the page and its link preview with the title and year, pointing at the first tab', () => {
		const metadata = filmMetadata(film());

		expect(metadata.title).toBe('Parasite (2019)');
		expect(metadata.alternates?.canonical).toBe('/film/496243-parasite/theme');
		expect(metadata.openGraph).toMatchObject({
			title: 'Parasite (2019)',
			url: '/film/496243-parasite/theme',
			description: 'A poor family schemes to become employed by a wealthy one.',
			images: [{ url: 'https://image.tmdb.org/t/p/w1280/backdrop.jpg', width: 1280, height: 720 }],
		});
	});

	it('shares the poster when there is no backdrop', () => {
		expect(filmMetadata(film({ backdrop_path: null })).openGraph).toMatchObject({
			images: [{ url: 'https://image.tmdb.org/t/p/w500/poster.jpg', width: 500, height: 750 }],
		});
	});

	it('leaves the year out when the release date is unknown', () => {
		expect(filmMetadata(film({ release_date: '' })).title).toBe('Parasite');
	});

	it('cuts a long synopsis at a word, and falls back to the tagline without one', () => {
		const long = filmMetadata(film({ overview: 'word '.repeat(60).trim() })).description!;
		expect(long.length).toBeLessThanOrEqual(200);
		expect(long).toMatch(/word…$/);

		expect(filmMetadata(film({ overview: ' ' })).description).toBe('Act like you own the place.');
	});
});

describe('filmJsonLd', () => {
	it('describes the film as a schema.org Movie', () => {
		expect(filmJsonLd(film(), credits)).toEqual({
			'@context': 'https://schema.org',
			'@type': 'Movie',
			name: 'Parasite',
			url: 'http://localhost:3000/film/496243-parasite/theme',
			image: 'https://image.tmdb.org/t/p/w500/poster.jpg',
			description: 'A poor family schemes to become employed by a wealthy one.',
			datePublished: '2019',
			duration: 'PT133M',
			genre: ['Comedy', 'Drama'],
			director: [{ '@type': 'Person', name: 'Bong Joon Ho' }],
			sameAs: ['https://www.imdb.com/title/tt6751668/', 'https://www.wikidata.org/wiki/Q61448040'],
		});
	});

	it('leaves out what TMDB doesn\'t have', () => {
		const sparse = filmJsonLd(
			film({ poster_path: null, overview: '', tagline: '', release_date: '', runtime: 0, genres: [], imdb_id: null, wikidata_id: null }),
			{ cast: [], crew: [] },
		);
		expect(Object.keys(sparse)).toEqual(['@context', '@type', 'name', 'url']);
	});
});
