import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { generateFilmLineageWithSeries, getSavedFilmSuggestions } from './index';
import { FILM_LINEAGE_CACHE_VERSION, FILM_PATHS_CACHE_VERSION, type FilmLineage, type FilmSeries, type FilmSuggestions } from './types';

const mockedSend = vi.hoisted(() => vi.fn());
const mockedGenerateThematic = vi.hoisted(() => vi.fn());
const mockedGenerateLineage = vi.hoisted(() => vi.fn());
const mockedGetFilmData = vi.hoisted(() => vi.fn());
const mockedGetFilmSeries = vi.hoisted(() => vi.fn());

vi.mock('@/lib/dynamodb/client', () => ({
	ddb: { send: mockedSend },
	tableName: (base: string) => `test-${base}`,
}));
vi.mock('./generators/thematic', () => ({ generateThematicGroups: mockedGenerateThematic }));
vi.mock('./generators/lineage', () => ({ generateLineageGroups: mockedGenerateLineage }));
vi.mock('./series', () => ({ getFilmSeries: mockedGetFilmSeries }));
vi.mock('@/lib/tmdb/film', () => ({ getFilmData: mockedGetFilmData }));

const roadmap = (movie: string): FilmSuggestions => ({ movie, groups: [] });

beforeEach(() => {
	mockedSend.mockReset();
	mockedGenerateThematic.mockReset();
	mockedGenerateLineage.mockReset();
	mockedGetFilmData.mockReset();
	mockedGetFilmSeries.mockReset();
});

describe('generateFilmLineageWithSeries', () => {
	const lineage: FilmLineage = { movie: 'Mad Max 2', groups: [] };
	const series: FilmSeries = {
		name: 'Mad Max Collection',
		films: [{ id: 1, title: 'Mad Max', release_year: '1979', poster_path: null }],
	};

	const lineageCacheHit = () => mockedSend.mockImplementation(async (command: GetCommand | PutCommand) => {
		if (command instanceof GetCommand) return { Item: { promptVersion: FILM_LINEAGE_CACHE_VERSION, lineage } };
		return {};
	});

	it('returns the series beside the lineage groups', async () => {
		lineageCacheHit();
		mockedGetFilmSeries.mockResolvedValue(series);

		expect(await generateFilmLineageWithSeries('2')).toEqual({ ...lineage, series });
	});

	it('leaves the series out when the film has none', async () => {
		lineageCacheHit();
		mockedGetFilmSeries.mockResolvedValue(null);

		expect(await generateFilmLineageWithSeries('2')).toEqual(lineage);
	});

	it('still returns the lineage when the series lookup fails', async () => {
		const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
		lineageCacheHit();
		mockedGetFilmSeries.mockRejectedValue(new Error('TMDB down'));

		expect(await generateFilmLineageWithSeries('2')).toEqual(lineage);
		expect(consoleError).toHaveBeenCalled();
	});

	it('rejects when the lineage fails, even with a series', async () => {
		mockedSend.mockResolvedValue({});
		mockedGetFilmData.mockRejectedValue(new Error('TMDB down'));
		mockedGetFilmSeries.mockResolvedValue(series);

		await expect(generateFilmLineageWithSeries('2')).rejects.toThrow('TMDB down');
	});

	it('caches a fresh lineage without the series', async () => {
		mockedSend.mockResolvedValue({});
		mockedGetFilmData.mockResolvedValue({ film: { title: 'Mad Max 2' }, credits: { cast: [], crew: [] } });
		mockedGenerateLineage.mockResolvedValue([]);
		mockedGetFilmSeries.mockResolvedValue(series);

		await generateFilmLineageWithSeries('2');

		const put = mockedSend.mock.calls.map(([command]) => command).find(command => command instanceof PutCommand);
		expect((put as PutCommand).input.Item?.lineage).toEqual(lineage);
	});
});

describe('getSavedFilmSuggestions', () => {
	it('returns only the hits, keyed by film id, without generating the misses', async () => {
		mockedSend.mockImplementation(async (command: GetCommand) => {
			const { filmId } = command.input.Key as { filmId: string };
			if (filmId === '1') return { Item: { filmId, promptVersion: FILM_PATHS_CACHE_VERSION, roadmap: roadmap('One') } };
			if (filmId === '2') return { Item: { filmId, promptVersion: FILM_PATHS_CACHE_VERSION - 1, roadmap: roadmap('Stale') } };
			if (filmId === '3') throw new Error('dynamo down');
			return {};
		});

		const result = await getSavedFilmSuggestions(['1', '2', '3', '4']);

		expect(result).toEqual({ '1': roadmap('One') });
		expect(mockedSend).toHaveBeenCalledTimes(4);
		expect(mockedGenerateThematic).not.toHaveBeenCalled();
		expect(mockedGetFilmData).not.toHaveBeenCalled();
	});

	it('is empty for no ids', async () => {
		expect(await getSavedFilmSuggestions([])).toEqual({});
		expect(mockedSend).not.toHaveBeenCalled();
	});
});
