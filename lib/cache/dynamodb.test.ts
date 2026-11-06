import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { getCachedFilmTone, putCachedFilmTone, getCachedPersonFilmography, putCachedPersonFilmography } from './dynamodb';
import type { FilmTone } from '@/lib/tone';
import { PERSON_FILMOGRAPHY_CACHE_VERSION, type PersonPoolFilm } from '@/lib/suggestions/types';

// vi.hoisted, not `vi.mocked(ddb.send)` after the fact — the real
// DynamoDBDocumentClient['send'] type is overloaded, and mocking it that way
// collapses to an overload TS can't accept a plain resolved value against.
// A plain vi.fn(), created and referenced directly, sidesteps that entirely.
const mockedSend = vi.hoisted(() => vi.fn());

vi.mock('@/lib/dynamodb/client', () => ({
	ddb: { send: mockedSend },
	tableName: (base: string) => `test-${base}`,
}));

const tone: FilmTone = {
	energy: 1,
	impact: -1,
	world: -2,
	stimulus: 0,
	tone: -1,
	logic: 0,
	confidence: 'high',
};

beforeEach(() => {
	mockedSend.mockReset();
});

describe('getCachedFilmTone', () => {
	it('returns the cached tone on a matching-version hit', async () => {
		mockedSend.mockResolvedValue({ Item: { filmId: '27205', promptVersion: 1, tone } });

		const result = await getCachedFilmTone('27205');

		expect(result).toEqual(tone);
		const command = mockedSend.mock.calls[0][0];
		expect(command).toBeInstanceOf(GetCommand);
		expect((command as GetCommand).input.Key).toEqual({ filmId: '27205' });
	});

	it('returns null when there is no Item', async () => {
		mockedSend.mockResolvedValue({});
		expect(await getCachedFilmTone('27205')).toBeNull();
	});

	it('returns null (a miss) when the stored promptVersion is stale', async () => {
		mockedSend.mockResolvedValue({ Item: { filmId: '27205', promptVersion: 0, tone } });
		expect(await getCachedFilmTone('27205')).toBeNull();
	});

	it('returns null when the send rejects, rather than throwing', async () => {
		mockedSend.mockRejectedValue(new Error('dynamo down'));
		expect(await getCachedFilmTone('27205')).toBeNull();
	});
});

describe('putCachedFilmTone', () => {
	it('writes filmId, the current promptVersion, and the tone', async () => {
		mockedSend.mockResolvedValue({});

		await putCachedFilmTone('27205', tone);

		const command = mockedSend.mock.calls[0][0];
		expect(command).toBeInstanceOf(PutCommand);
		const item = (command as PutCommand).input.Item as Record<string, unknown>;
		expect(item.filmId).toBe('27205');
		expect(item.promptVersion).toBe(1);
		expect(item.tone).toEqual(tone);
		expect(typeof item.generatedAt).toBe('string');
	});

	it('does not throw when the send rejects', async () => {
		mockedSend.mockRejectedValue(new Error('dynamo down'));
		await expect(putCachedFilmTone('27205', tone)).resolves.toBeUndefined();
	});
});

const films: PersonPoolFilm[] = [{ title: 'Film', release_year: '2020', reason: 'Directed', id: 1, poster_path: '/p.jpg', genre_ids: [18] }];

describe('getCachedPersonFilmography', () => {
	it('returns the cached films on a fresh, matching-version hit', async () => {
		mockedSend.mockResolvedValue({
			Item: { personId: '123', rolesKey: 'director', promptVersion: PERSON_FILMOGRAPHY_CACHE_VERSION, fetchedAt: new Date().toISOString(), films },
		});

		const result = await getCachedPersonFilmography(123, 'director');

		expect(result).toEqual(films);
		const command = mockedSend.mock.calls[0][0];
		expect(command).toBeInstanceOf(GetCommand);
		expect((command as GetCommand).input.Key).toEqual({ personId: '123', rolesKey: 'director' });
	});

	it('is a hit even when the cached result is an empty array', async () => {
		mockedSend.mockResolvedValue({
			Item: { personId: '123', rolesKey: 'director', promptVersion: PERSON_FILMOGRAPHY_CACHE_VERSION, fetchedAt: new Date().toISOString(), films: [] },
		});
		expect(await getCachedPersonFilmography(123, 'director')).toEqual([]);
	});

	it('returns null when there is no Item', async () => {
		mockedSend.mockResolvedValue({});
		expect(await getCachedPersonFilmography(123, 'director')).toBeNull();
	});

	it('returns null (a miss) when the stored promptVersion is stale', async () => {
		mockedSend.mockResolvedValue({
			Item: { personId: '123', rolesKey: 'director', promptVersion: 0, fetchedAt: new Date().toISOString(), films },
		});
		expect(await getCachedPersonFilmography(123, 'director')).toBeNull();
	});

	it('returns null (a miss) once fetchedAt is older than 30 days', async () => {
		const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
		mockedSend.mockResolvedValue({
			Item: { personId: '123', rolesKey: 'director', promptVersion: PERSON_FILMOGRAPHY_CACHE_VERSION, fetchedAt: thirtyOneDaysAgo, films },
		});
		expect(await getCachedPersonFilmography(123, 'director')).toBeNull();
	});

	it('returns a hit just inside the 30-day window', async () => {
		const twentyNineDaysAgo = new Date(Date.now() - 29 * 24 * 60 * 60 * 1000).toISOString();
		mockedSend.mockResolvedValue({
			Item: { personId: '123', rolesKey: 'director', promptVersion: PERSON_FILMOGRAPHY_CACHE_VERSION, fetchedAt: twentyNineDaysAgo, films },
		});
		expect(await getCachedPersonFilmography(123, 'director')).toEqual(films);
	});

	it('returns null when the send rejects, rather than throwing', async () => {
		mockedSend.mockRejectedValue(new Error('dynamo down'));
		expect(await getCachedPersonFilmography(123, 'director')).toBeNull();
	});
});

describe('putCachedPersonFilmography', () => {
	it('writes personId (stringified), rolesKey, the current promptVersion, and films', async () => {
		mockedSend.mockResolvedValue({});

		await putCachedPersonFilmography(123, 'director+writer', films);

		const command = mockedSend.mock.calls[0][0];
		expect(command).toBeInstanceOf(PutCommand);
		const item = (command as PutCommand).input.Item as Record<string, unknown>;
		expect(item.personId).toBe('123');
		expect(item.rolesKey).toBe('director+writer');
		expect(item.promptVersion).toBe(PERSON_FILMOGRAPHY_CACHE_VERSION);
		expect(item.films).toEqual(films);
		expect(typeof item.fetchedAt).toBe('string');
	});

	it('writes an empty films array as-is (a thin filmography is still cached)', async () => {
		mockedSend.mockResolvedValue({});

		await putCachedPersonFilmography(123, 'director', []);

		const item = (mockedSend.mock.calls[0][0] as PutCommand).input.Item as Record<string, unknown>;
		expect(item.films).toEqual([]);
	});

	it('does not throw when the send rejects', async () => {
		mockedSend.mockRejectedValue(new Error('dynamo down'));
		await expect(putCachedPersonFilmography(123, 'director', films)).resolves.toBeUndefined();
	});
});
