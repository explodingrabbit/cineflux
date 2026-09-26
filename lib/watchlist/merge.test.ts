import { describe, expect, it } from 'vitest';
import { isValidEntry, mergeEntries } from './merge';
import type { WatchlistEntry } from './index';

const entry = (filmId: number, addedAt: string, overrides: Partial<WatchlistEntry> = {}): WatchlistEntry => ({
	filmId,
	title: `Film ${filmId}`,
	year: null,
	posterPath: null,
	addedAt,
	...overrides,
});

describe('watchlist/merge', () => {
	it('returns an empty list when both sides are empty', () => {
		expect(mergeEntries([], [])).toEqual([]);
	});

	it('seeds from local when remote is empty', () => {
		const local = [entry(1, '2026-01-01T00:00:00.000Z'), entry(2, '2026-01-02T00:00:00.000Z')];
		expect(mergeEntries([], local)).toEqual(local);
	});

	it('leaves remote unchanged when local is empty', () => {
		const remote = [entry(1, '2026-01-01T00:00:00.000Z'), entry(2, '2026-01-02T00:00:00.000Z')];
		expect(mergeEntries(remote, [])).toEqual(remote);
	});

	it('keeps the whole earlier entry, not just its timestamp, when filmId overlaps', () => {
		const remote = [entry(1, '2026-01-05T00:00:00.000Z', { title: 'Later title' })];
		const local = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'Earlier title' })];

		const merged = mergeEntries(remote, local);

		expect(merged).toHaveLength(1);
		expect(merged[0].addedAt).toBe('2026-01-01T00:00:00.000Z');
		expect(merged[0].title).toBe('Earlier title');
	});

	it('keeps the remote-side entry when both sides have the same addedAt', () => {
		// Not `<`, so the first-encountered entry (remote, per the
		// [...remote, ...local] iteration order) wins on a tie.
		const remote = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'From remote' })];
		const local = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'From local' })];

		const merged = mergeEntries(remote, local);

		expect(merged[0].title).toBe('From remote');
	});

	it('carries an attribute only the losing side has (e.g. tone) across a real addedAt conflict', () => {
		// The actual reported bug: an older remote row (added via normal
		// browsing) has an earlier addedAt than a freshly re-imported local
		// copy carrying a `tone` score, so the remote entry wins the "whole
		// entry" tie-break — but tone must still survive, since remote simply
		// doesn't have an opinion on it.
		const remote = [entry(1, '2024-01-01T00:00:00.000Z')];
		const local = [entry(1, '2026-09-20T00:00:00.000Z', { tone: { energy: 2, impact: -1 } })];

		const merged = mergeEntries(remote, local);

		expect(merged[0].addedAt).toBe('2024-01-01T00:00:00.000Z');
		expect(merged[0].tone).toEqual({ energy: 2, impact: -1 });
	});

	it('prefers the winning side value when both sides define the same unmodeled attribute', () => {
		const remote = [entry(1, '2024-01-01T00:00:00.000Z', { tone: { energy: -1 } })];
		const local = [entry(1, '2026-09-20T00:00:00.000Z', { tone: { energy: 2 } })];

		const merged = mergeEntries(remote, local);

		expect(merged[0].tone).toEqual({ energy: -1 });
	});

	it('sorts the merged result by addedAt ascending regardless of input order', () => {
		const remote = [entry(3, '2026-01-03T00:00:00.000Z')];
		const local = [entry(1, '2026-01-01T00:00:00.000Z'), entry(2, '2026-01-02T00:00:00.000Z')];

		const merged = mergeEntries(remote, local);

		expect(merged.map(e => e.filmId)).toEqual([1, 2, 3]);
	});

	it('is idempotent — merging the result with itself again changes nothing', () => {
		const remote = [entry(1, '2026-01-01T00:00:00.000Z')];
		const local = [entry(2, '2026-01-02T00:00:00.000Z')];

		const merged = mergeEntries(remote, local);
		const remerged = mergeEntries(merged, []);

		expect(remerged).toEqual(merged);
	});

	it('isValidEntry rejects non-objects, null, and missing/wrong-typed fields', () => {
		expect(isValidEntry(null)).toBe(false);
		expect(isValidEntry(undefined)).toBe(false);
		expect(isValidEntry('not an object')).toBe(false);
		expect(isValidEntry({ filmId: 1 })).toBe(false); // missing addedAt
		expect(isValidEntry({ filmId: '1', addedAt: '2026-01-01T00:00:00.000Z' })).toBe(false); // wrong filmId type
		expect(isValidEntry({ filmId: 1, addedAt: 12345 })).toBe(false); // wrong addedAt type
		expect(isValidEntry({ filmId: 1, addedAt: '2026-01-01T00:00:00.000Z', watchedAt: 12345 })).toBe(false); // wrong watchedAt type
	});

	it('isValidEntry accepts a well-formed entry with watchedAt', () => {
		expect(isValidEntry(entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-02-01T00:00:00.000Z' }))).toBe(true);
	});

	it('isValidEntry accepts a well-formed entry', () => {
		expect(isValidEntry(entry(1, '2026-01-01T00:00:00.000Z'))).toBe(true);
	});

	it('filters out malformed entries before merging', () => {
		const local = [entry(1, '2026-01-01T00:00:00.000Z'), { filmId: 'bad' }];
		const merged = mergeEntries([], (local as unknown[]).filter(isValidEntry) as WatchlistEntry[]);
		expect(merged).toHaveLength(1);
		expect(merged[0].filmId).toBe(1);
	});

	describe('watchedAt', () => {
		it('carries a local-only watchedAt across unchanged', () => {
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-01-10T00:00:00.000Z' })];
			expect(mergeEntries([], local)[0].watchedAt).toBe('2026-01-10T00:00:00.000Z');
		});

		it('carries a remote-only watchedAt across unchanged', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-01-10T00:00:00.000Z' })];
			expect(mergeEntries(remote, [])[0].watchedAt).toBe('2026-01-10T00:00:00.000Z');
		});

		it('treats the film as watched when either side has a watchedAt', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-01-10T00:00:00.000Z' })];
			const local = [entry(1, '2026-01-01T00:00:00.000Z')];
			expect(mergeEntries(remote, local)[0].watchedAt).toBe('2026-01-10T00:00:00.000Z');
		});

		it('keeps the earlier watchedAt when both sides have one', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-01-15T00:00:00.000Z' })];
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { watchedAt: '2026-01-05T00:00:00.000Z' })];
			expect(mergeEntries(remote, local)[0].watchedAt).toBe('2026-01-05T00:00:00.000Z');
		});

		it('stays unwatched when neither side has a watchedAt', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z')];
			const local = [entry(1, '2026-01-01T00:00:00.000Z')];
			expect(mergeEntries(remote, local)[0].watchedAt).toBeUndefined();
		});

		it('the merged watchedAt does not depend on which side won the base fields', () => {
			// local wins the base fields (earlier addedAt) but remote is the
			// one with the watchedAt — the two must combine, not be tied to
			// whichever side supplied title/year/etc.
			const remote = [entry(1, '2026-01-05T00:00:00.000Z', { title: 'Later add', watchedAt: '2026-01-10T00:00:00.000Z' })];
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'Earlier add' })];

			const merged = mergeEntries(remote, local)[0];

			expect(merged.title).toBe('Earlier add');
			expect(merged.watchedAt).toBe('2026-01-10T00:00:00.000Z');
		});
	});
});
