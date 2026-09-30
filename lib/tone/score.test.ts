import { beforeEach, describe, expect, it, vi } from 'vitest';
import { generateFilmTone } from './score';
import { createClient } from '@/lib/openai/client';
import { getFilmDetails } from '@/lib/tmdb/film';
import { getCachedFilmTone, putCachedFilmTone } from '@/lib/cache/dynamodb';
import type { FilmTone } from './index';

vi.mock('@/lib/openai/client', () => ({
	createClient: vi.fn(),
	logCompletionCost: vi.fn(),
}));
vi.mock('@/lib/tmdb/film', () => ({ getFilmDetails: vi.fn() }));
vi.mock('@/lib/cache/dynamodb', () => ({
	getCachedFilmTone: vi.fn(),
	putCachedFilmTone: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createClient);
const mockedGetFilmDetails = vi.mocked(getFilmDetails);
const mockedGetCachedFilmTone = vi.mocked(getCachedFilmTone);
const mockedPutCachedFilmTone = vi.mocked(putCachedFilmTone);

const tone: FilmTone = {
	energy: 1,
	impact: -1,
	world: -2,
	stimulus: 0,
	tone: -1,
	logic: 0,
	confidence: 'high',
};

const fakeOpenAiClient = (scored: FilmTone) => ({
	chat: {
		completions: {
			create: vi.fn().mockResolvedValue({
				choices: [{ message: { function_call: { arguments: JSON.stringify(scored) } } }],
				usage: undefined,
			}),
		},
	},
});

beforeEach(() => {
	mockedCreateClient.mockReset();
	mockedGetFilmDetails.mockReset();
	mockedGetCachedFilmTone.mockReset();
	mockedPutCachedFilmTone.mockReset().mockResolvedValue(undefined);
});

describe('generateFilmTone', () => {
	it('returns the cached tone without calling TMDB or OpenAI on a cache hit', async () => {
		mockedGetCachedFilmTone.mockResolvedValue(tone);

		const result = await generateFilmTone('27205');

		expect(result).toEqual(tone);
		expect(mockedGetFilmDetails).not.toHaveBeenCalled();
		expect(mockedCreateClient).not.toHaveBeenCalled();
		expect(mockedPutCachedFilmTone).not.toHaveBeenCalled();
	});

	it('scores via TMDB + OpenAI and writes the cache on a cache miss', async () => {
		mockedGetCachedFilmTone.mockResolvedValue(null);
		mockedGetFilmDetails.mockResolvedValue({ title: 'Inception', release_date: '2010-07-16' } as Awaited<ReturnType<typeof getFilmDetails>>);
		mockedCreateClient.mockResolvedValue(fakeOpenAiClient(tone) as unknown as Awaited<ReturnType<typeof createClient>>);

		const result = await generateFilmTone('27205');

		expect(result).toEqual(tone);
		expect(mockedGetFilmDetails).toHaveBeenCalledWith('27205');
		expect(mockedPutCachedFilmTone).toHaveBeenCalledWith('27205', tone);
	});

	it('passes a null year when the film has no release date', async () => {
		mockedGetCachedFilmTone.mockResolvedValue(null);
		mockedGetFilmDetails.mockResolvedValue({ title: 'Untitled', release_date: '' } as Awaited<ReturnType<typeof getFilmDetails>>);
		const client = fakeOpenAiClient(tone);
		mockedCreateClient.mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);

		await generateFilmTone('999');

		expect(client.chat.completions.create.mock.calls[0][0].messages[1].content).toContain('year unknown');
	});

	it('propagates a TMDB lookup failure without writing the cache', async () => {
		mockedGetCachedFilmTone.mockResolvedValue(null);
		mockedGetFilmDetails.mockRejectedValue(new Error('tmdb down'));

		await expect(generateFilmTone('27205')).rejects.toThrow('tmdb down');
		expect(mockedPutCachedFilmTone).not.toHaveBeenCalled();
	});

	it('propagates an OpenAI failure without writing the cache', async () => {
		mockedGetCachedFilmTone.mockResolvedValue(null);
		mockedGetFilmDetails.mockResolvedValue({ title: 'Inception', release_date: '2010-07-16' } as Awaited<ReturnType<typeof getFilmDetails>>);
		mockedCreateClient.mockRejectedValue(new Error('openai down'));

		await expect(generateFilmTone('27205')).rejects.toThrow('openai down');
		expect(mockedPutCachedFilmTone).not.toHaveBeenCalled();
	});
});
