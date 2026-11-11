import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getFilmSeries, seriesForFilm } from './series';
import type { FilmCollection } from './types';

const mockedGetFilmDetails = vi.hoisted(() => vi.fn());
const mockedGetCollectionDetails = vi.hoisted(() => vi.fn());
const mockedGetCached = vi.hoisted(() => vi.fn());
const mockedPutCached = vi.hoisted(() => vi.fn());

vi.mock('@/lib/tmdb/film', () => ({ getFilmDetails: mockedGetFilmDetails }));
vi.mock('@/lib/tmdb/collection', () => ({ getCollectionDetails: mockedGetCollectionDetails }));
vi.mock('@/lib/cache/dynamodb', () => ({
	getCachedFilmCollection: mockedGetCached,
	putCachedFilmCollection: mockedPutCached,
}));

const collection: FilmCollection = {
	name: 'Mad Max Collection',
	films: [
		{ id: 3, title: 'Mad Max Beyond Thunderdome', release_date: '1985-06-29', poster_path: '/c.jpg' },
		{ id: 9, title: 'Untitled Mad Max', release_date: null, poster_path: null },
		{ id: 4, title: 'Mad Max: The Wasteland', release_date: '2099-01-01', poster_path: null },
		{ id: 1, title: 'Mad Max', release_date: '1979-04-12', poster_path: '/a.jpg' },
		{ id: 2, title: 'Mad Max 2', release_date: '1981-12-24', poster_path: '/b.jpg' },
	],
};

beforeEach(() => {
	vi.spyOn(console, 'info').mockImplementation(() => {});
	mockedGetFilmDetails.mockReset();
	mockedGetCollectionDetails.mockReset();
	mockedGetCached.mockReset();
	mockedPutCached.mockReset();
});

describe('seriesForFilm', () => {
	it('lists the other released films in release order', () => {
		expect(seriesForFilm(collection, 2)).toEqual({
			name: 'Mad Max Collection',
			films: [
				{ id: 1, title: 'Mad Max', release_year: '1979', poster_path: '/a.jpg' },
				{ id: 3, title: 'Mad Max Beyond Thunderdome', release_year: '1985', poster_path: '/c.jpg' },
			],
		});
	});

	it('counts a film released today', () => {
		const ids = seriesForFilm(collection, 2, new Date('2099-01-01T12:00:00Z'))?.films.map(f => f.id);
		expect(ids).toEqual([1, 3, 4]);
	});

	it('is null when every other film is unreleased', () => {
		const unmade: FilmCollection = {
			name: 'Unmade',
			films: [
				{ id: 5, title: 'Only', release_date: '2000-01-01', poster_path: null },
				{ id: 6, title: 'Sequel', release_date: null, poster_path: null },
			],
		};
		expect(seriesForFilm(unmade, 5)).toBeNull();
	});

	it('orders films from the same year by full date', () => {
		const sameYear: FilmCollection = {
			name: 'Pair',
			films: [
				{ id: 2, title: 'Later', release_date: '2003-11-05', poster_path: null },
				{ id: 1, title: 'Earlier', release_date: '2003-05-15', poster_path: null },
			],
		};
		expect(seriesForFilm(sameYear, 99)?.films.map(f => f.id)).toEqual([1, 2]);
	});

	it('is null when the viewed film is the only one in the collection', () => {
		const solo: FilmCollection = { name: 'Solo', films: [{ id: 5, title: 'Only', release_date: '2000-01-01', poster_path: null }] };
		expect(seriesForFilm(solo, 5)).toBeNull();
	});

	it('does not change the collection it was given', () => {
		const before = structuredClone(collection);
		seriesForFilm(collection, 1);
		expect(collection).toEqual(before);
	});
});

describe('getFilmSeries', () => {
	it('is null without a TMDB collection lookup when the film belongs to none', async () => {
		mockedGetFilmDetails.mockResolvedValue({ id: 7, belongs_to_collection: null });

		expect(await getFilmSeries('7')).toBeNull();
		expect(mockedGetCached).not.toHaveBeenCalled();
		expect(mockedGetCollectionDetails).not.toHaveBeenCalled();
	});

	it('uses the cached collection on a hit', async () => {
		mockedGetFilmDetails.mockResolvedValue({ id: 1, belongs_to_collection: { id: 8945 } });
		mockedGetCached.mockResolvedValue(collection);

		const series = await getFilmSeries('1');

		expect(mockedGetCached).toHaveBeenCalledWith(8945);
		expect(mockedGetCollectionDetails).not.toHaveBeenCalled();
		expect(mockedPutCached).not.toHaveBeenCalled();
		expect(series?.films.map(f => f.id)).toEqual([2, 3]);
	});

	it('fetches and caches the whole collection, viewed film included, on a miss', async () => {
		mockedGetFilmDetails.mockResolvedValue({ id: 1, belongs_to_collection: { id: 8945 } });
		mockedGetCached.mockResolvedValue(null);
		mockedGetCollectionDetails.mockResolvedValue({
			id: 8945,
			name: 'Mad Max Collection',
			parts: [
				{ id: 1, title: 'Mad Max', release_date: '1979-04-12', poster_path: '/a.jpg' },
				{ id: 2, title: 'Mad Max 2', release_date: '1981-12-24', poster_path: undefined },
				{ id: 9, title: 'Untitled Mad Max', release_date: '', poster_path: undefined },
			],
		});

		const series = await getFilmSeries('1');

		expect(mockedPutCached).toHaveBeenCalledWith(8945, {
			name: 'Mad Max Collection',
			films: [
				{ id: 1, title: 'Mad Max', release_date: '1979-04-12', poster_path: '/a.jpg' },
				{ id: 2, title: 'Mad Max 2', release_date: '1981-12-24', poster_path: null },
				{ id: 9, title: 'Untitled Mad Max', release_date: null, poster_path: null },
			],
		});
		expect(series).toEqual({
			name: 'Mad Max Collection',
			films: [{ id: 2, title: 'Mad Max 2', release_year: '1981', poster_path: null }],
		});
	});

	it('rejects when TMDB fails', async () => {
		mockedGetFilmDetails.mockRejectedValue(new Error('TMDB API error: 500'));
		await expect(getFilmSeries('1')).rejects.toThrow('TMDB API error');
	});
});
