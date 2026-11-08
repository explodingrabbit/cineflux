import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { getSavedFilmSuggestions } from './index';
import { FILM_PATHS_CACHE_VERSION, type FilmSuggestions } from './types';

const mockedSend = vi.hoisted(() => vi.fn());
const mockedGenerateThematic = vi.hoisted(() => vi.fn());
const mockedGetFilmData = vi.hoisted(() => vi.fn());

vi.mock('@/lib/dynamodb/client', () => ({
	ddb: { send: mockedSend },
	tableName: (base: string) => `test-${base}`,
}));
vi.mock('./generators/thematic', () => ({ generateThematicGroups: mockedGenerateThematic }));
vi.mock('@/lib/tmdb/film', () => ({ getFilmData: mockedGetFilmData }));

const roadmap = (movie: string): FilmSuggestions => ({ movie, groups: [] });

beforeEach(() => {
	mockedSend.mockReset();
	mockedGenerateThematic.mockReset();
	mockedGetFilmData.mockReset();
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
