import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import { getCachedFilmTone, putCachedFilmTone } from './dynamodb';
import type { FilmTone } from '@/lib/watchlist';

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
