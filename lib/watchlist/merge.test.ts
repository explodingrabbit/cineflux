import { describe, expect, it } from 'vitest';
import { isLive, isValidEntry, mergeEntries, mergeWatchlistRecords, resolveEntryWrite, timestampAfter } from './merge';
import type { FilmTone, WatchlistEntry } from './index';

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
		// The first-encountered entry (remote, per the [...remote, ...local]
		// iteration order) wins on a tie.
		const remote = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'From remote' })];
		const local = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'From local' })];

		const merged = mergeEntries(remote, local);

		expect(merged[0].title).toBe('From remote');
	});

	it('carries an attribute only the losing side has across a real addedAt conflict', () => {
		// An older remote row (added via normal browsing) has an earlier
		// addedAt than a freshly re-imported local copy carrying some field
		// this version of the app doesn't model, so the remote entry wins the
		// "whole entry" tie-break — but that field must still survive, since
		// remote simply doesn't have an opinion on it.
		const remote = [entry(1, '2024-01-01T00:00:00.000Z')];
		const local = [entry(1, '2026-09-20T00:00:00.000Z', { someFutureField: 'x' } as Partial<WatchlistEntry>)];

		const merged = mergeEntries(remote, local);

		expect(merged[0].addedAt).toBe('2024-01-01T00:00:00.000Z');
		expect(merged[0].someFutureField).toBe('x');
	});

	it('prefers the winning side value when both sides define the same unmodeled attribute', () => {
		const remote = [entry(1, '2024-01-01T00:00:00.000Z', { someFutureField: 'from remote' } as Partial<WatchlistEntry>)];
		const local = [entry(1, '2026-09-20T00:00:00.000Z', { someFutureField: 'from local' } as Partial<WatchlistEntry>)];

		const merged = mergeEntries(remote, local);

		expect(merged[0].someFutureField).toBe('from remote');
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
		expect(isValidEntry({ filmId: 1, addedAt: '2026-01-01T00:00:00.000Z', removedAt: 12345 })).toBe(false); // wrong removedAt type
		expect(isValidEntry({ filmId: 1, addedAt: '2026-01-01T00:00:00.000Z', lastAddedAt: 12345 })).toBe(false); // wrong lastAddedAt type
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

	describe('watchedOnly', () => {
		const flagged = (addedAt: string, watchedAt: string) => entry(1, addedAt, { watchedAt, watchedOnly: true });

		it('carries the flag across when the only copy has it', () => {
			expect(mergeEntries([], [flagged('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')])[0].watchedOnly).toBe(true);
		});

		it('keeps the flag when every copy has it', () => {
			const remote = [flagged('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')];
			const local = [flagged('2026-01-01T00:00:00.000Z', '2026-01-03T00:00:00.000Z')];
			expect(mergeEntries(remote, local)[0].watchedOnly).toBe(true);
		});

		it('drops the flag when a copy without it was queued', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z')];
			const local = [flagged('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z')];
			const merged = mergeEntries(remote, local)[0];
			expect(merged.watchedAt).toBe('2026-01-02T00:00:00.000Z');
			expect(merged.watchedOnly).toBeUndefined();
		});

		it('never sets the flag on an unwatched film', () => {
			expect(mergeEntries([], [entry(1, '2026-01-01T00:00:00.000Z', { watchedOnly: true })])[0].watchedOnly).toBeUndefined();
		});

		it('is rejected as a non-boolean by isValidEntry', () => {
			expect(isValidEntry({ filmId: 1, addedAt: '2026-01-01T00:00:00.000Z', watchedOnly: 'yes' })).toBe(false);
			expect(isValidEntry(flagged('2026-01-01T00:00:00.000Z', '2026-01-02T00:00:00.000Z'))).toBe(true);
		});
	});

	describe('tone', () => {
		const tone: FilmTone = {
			energy: 1,
			impact: -1,
			world: -2,
			stimulus: 0,
			tone: -1,
			logic: 0,
			confidence: 'high',
		};

		it('carries a local-only tone across unchanged', () => {
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { tone })];
			expect(mergeEntries([], local)[0].tone).toEqual(tone);
		});

		it('carries a remote-only tone across unchanged', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z', { tone })];
			expect(mergeEntries(remote, [])[0].tone).toEqual(tone);
		});

		it('does not depend on which side won the base fields — a toneless copy racing in must not erase an already-computed tone', () => {
			// Mirrors the watchedAt case above: the side with the tone isn't
			// necessarily the side that wins addedAt/title/etc.
			const remote = [entry(1, '2026-01-05T00:00:00.000Z', { title: 'Later add', tone })];
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'Earlier add' })];

			const merged = mergeEntries(remote, local)[0];

			expect(merged.title).toBe('Earlier add');
			expect(merged.tone).toEqual(tone);
		});

		it('stays toneless when neither side has one', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z')];
			const local = [entry(1, '2026-01-01T00:00:00.000Z')];
			expect(mergeEntries(remote, local)[0].tone).toBeUndefined();
		});
	});

	describe('genres', () => {
		it('carries a local-only genres array across unchanged', () => {
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { genres: ['Horror'] })];
			expect(mergeEntries([], local)[0].genres).toEqual(['Horror']);
		});

		it('carries a remote-only genres array across unchanged', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z', { genres: ['Horror'] })];
			expect(mergeEntries(remote, [])[0].genres).toEqual(['Horror']);
		});

		it('does not depend on which side won the base fields — a genre-less copy racing in must not erase already-fetched genres', () => {
			// Mirrors the tone case above: the side with genres isn't
			// necessarily the side that wins addedAt/title/etc.
			const remote = [entry(1, '2026-01-05T00:00:00.000Z', { title: 'Later add', genres: ['Horror'] })];
			const local = [entry(1, '2026-01-01T00:00:00.000Z', { title: 'Earlier add' })];

			const merged = mergeEntries(remote, local)[0];

			expect(merged.title).toBe('Earlier add');
			expect(merged.genres).toEqual(['Horror']);
		});

		it('has no genres when neither side has any', () => {
			const remote = [entry(1, '2026-01-01T00:00:00.000Z')];
			const local = [entry(1, '2026-01-01T00:00:00.000Z')];
			expect(mergeEntries(remote, local)[0].genres).toBeUndefined();
		});
	});

	describe('tombstones', () => {
		// Day N of January, so ordering reads at a glance.
		const t = (day: number) => `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`;
		const m = (...records: WatchlistEntry[]) => mergeWatchlistRecords(records);

		const stale = entry(1, t(1));
		const tombstone = entry(1, t(1), { removedAt: t(2) });
		const readd = entry(1, t(3), { removedAt: t(2) });

		it('isLive: no removedAt, or an add strictly after the removal', () => {
			expect(isLive(entry(1, t(1)))).toBe(true);
			expect(isLive(entry(1, t(3), { removedAt: t(2) }))).toBe(true);
			expect(isLive(entry(1, t(1), { removedAt: t(2) }))).toBe(false);
			expect(isLive(entry(1, t(2), { removedAt: t(2) }))).toBe(false);
			expect(isLive(entry(1, t(1), { lastAddedAt: t(3), removedAt: t(2) }))).toBe(true);
		});

		it('live vs live: earliest addedAt wins, watched on either side wins', () => {
			const merged = m(entry(1, t(5)), entry(1, t(1), { watchedAt: t(6) }));

			expect(merged.addedAt).toBe(t(1));
			expect(merged.watchedAt).toBe(t(6));
			expect(merged.removedAt).toBeUndefined();
			expect(isLive(merged)).toBe(true);
		});

		it('a removal beats an older live copy', () => {
			const merged = m(tombstone, stale);

			expect(isLive(merged)).toBe(false);
			expect(merged.removedAt).toBe(t(2));
		});

		it('a newer add beats an older removal, keeping removedAt', () => {
			const merged = m(entry(1, t(1), { removedAt: t(2) }), entry(1, t(3)));

			expect(isLive(merged)).toBe(true);
			expect(merged.addedAt).toBe(t(3));
			expect(merged.removedAt).toBe(t(2));
		});

		it('stale live + removal + re-add from three sources: live at the re-add, in every order and grouping', () => {
			const sources = [stale, tombstone, readd];
			const orderings = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(order => order.map(i => sources[i]));

			for (const [a, b, c] of orderings) {
				for (const merged of [m(a, b, c), m(m(a, b), c), m(a, m(b, c))]) {
					expect(isLive(merged)).toBe(true);
					expect(merged.addedAt).toBe(t(3));
					expect(merged.removedAt).toBe(t(2));
				}
			}
		});

		it('a watched flag on a discarded stale copy does not leak into the result', () => {
			const merged = m(entry(1, t(1), { watchedAt: t(4) }), readd);

			expect(isLive(merged)).toBe(true);
			expect(merged.watchedAt).toBeUndefined();
		});

		it('a re-added film is unwatched even though its old copy was watched', () => {
			const oldWatched = entry(1, t(1), { watchedAt: t(1), removedAt: t(2) });

			expect(m(oldWatched, readd).watchedAt).toBeUndefined();
		});

		it('removal wins when addedAt equals removedAt', () => {
			expect(isLive(m(entry(1, t(2)), entry(1, t(1), { removedAt: t(2) })))).toBe(false);
		});

		it('legacy records without removedAt merge as before, with no removedAt added', () => {
			const merged = m(entry(1, t(1), { title: 'Earlier' }), entry(1, t(2), { title: 'Later', watchedAt: t(3) }));

			expect(merged).toEqual({ ...entry(1, t(1), { title: 'Earlier' }), lastAddedAt: t(2), watchedAt: t(3) });
		});

		it('a removal falling between two merged adds does not discard the later add', () => {
			// A adds (1), B adds independently (5) and the two merge to
			// addedAt 1; A's offline removal (3) lands afterwards. B's add
			// came after the removal, so the film stays.
			const merged = m(m(entry(1, t(1)), entry(1, t(5))), entry(1, t(1), { removedAt: t(3) }));

			expect(isLive(merged)).toBe(true);
			expect(merged.addedAt).toBe(t(5));
			expect(merged.lastAddedAt).toBeUndefined();
		});

		it('keeps tone from a tombstone, so a re-add reuses it', () => {
			expect(m(entry(1, t(1), { tone: { energy: 1 } as FilmTone, removedAt: t(2) }), entry(1, t(3))).tone).toEqual({ energy: 1 });
		});

		describe('order independence', () => {
			const pool: WatchlistEntry[] = [
				entry(1, t(1)),
				entry(1, t(4)),
				entry(1, t(2), { watchedAt: t(3) }),
				entry(1, t(2), { watchedAt: t(3), watchedOnly: true }),
				entry(1, t(1), { removedAt: t(3) }),
				entry(1, t(5), { removedAt: t(3) }),
				entry(1, t(5), { removedAt: t(3), watchedAt: t(6) }),
				entry(1, t(1), { removedAt: t(7) }),
				entry(1, t(8), { removedAt: t(7) }),
			];

			it('is idempotent', () => {
				for (const x of pool) {
					expect(m(x, x)).toEqual(x);
					expect(m(m(x), x)).toEqual(x);
				}
			});

			it('is commutative', () => {
				for (const x of pool) for (const y of pool) {
					expect(m(x, y)).toEqual(m(y, x));
				}
			});

			it('is associative', () => {
				for (const x of pool) for (const y of pool) for (const z of pool) {
					const flat = m(x, y, z);
					expect(m(m(x, y), z)).toEqual(flat);
					expect(m(x, m(y, z))).toEqual(flat);
				}
			});
		});
	});

	describe('timestampAfter', () => {
		it('keeps a timestamp that is already later', () => {
			expect(timestampAfter('2026-01-02T00:00:00.000Z', '2026-01-01T00:00:00.000Z')).toBe('2026-01-02T00:00:00.000Z');
		});

		it('moves an equal or earlier timestamp to 1ms after', () => {
			expect(timestampAfter('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.001Z');
			expect(timestampAfter('2025-12-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')).toBe('2026-01-01T00:00:00.001Z');
		});
	});

	describe('resolveEntryWrite', () => {
		const t = (day: number) => `2026-01-${String(day).padStart(2, '0')}T00:00:00.000Z`;

		it('stores the incoming record when there is no row yet', () => {
			const incoming = entry(1, t(1), { removedAt: t(2) });
			expect(resolveEntryWrite(null, incoming)).toBe(incoming);
		});

		it('lets an un-watch replace a watched row', () => {
			expect(resolveEntryWrite(entry(1, t(1), { watchedAt: t(2) }), entry(1, t(1))).watchedAt).toBeUndefined();
		});

		it('lets a watch replace an unwatched row', () => {
			expect(resolveEntryWrite(entry(1, t(1)), entry(1, t(1), { watchedAt: t(2) })).watchedAt).toBe(t(2));
		});

		it('lets the written record decide the watchedOnly flag', () => {
			const queuedAgain = resolveEntryWrite(entry(1, t(1), { watchedAt: t(2), watchedOnly: true }), entry(1, t(1)));
			expect(queuedAgain.watchedAt).toBeUndefined();
			expect(queuedAgain.watchedOnly).toBeUndefined();

			const savedWatched = resolveEntryWrite(entry(1, t(1)), entry(1, t(1), { watchedAt: t(2), watchedOnly: true }));
			expect(savedWatched.watchedOnly).toBe(true);

			const watchedFromQueue = resolveEntryWrite(
				entry(1, t(1), { watchedAt: t(2), watchedOnly: true }),
				entry(1, t(1), { watchedAt: t(3) })
			);
			expect(watchedFromQueue.watchedOnly).toBeUndefined();
		});

		it('discards a stale write that predates a stored removal, watched state included', () => {
			const resolved = resolveEntryWrite(entry(1, t(1), { removedAt: t(3) }), entry(1, t(1), { watchedAt: t(4) }));

			expect(isLive(resolved)).toBe(false);
			expect(resolved.watchedAt).toBeUndefined();
		});

		it('applies a removal over a live row', () => {
			expect(isLive(resolveEntryWrite(entry(1, t(1), { watchedAt: t(2) }), entry(1, t(1), { removedAt: t(3) })))).toBe(false);
		});

		it('applies a re-add over a tombstone, unwatched', () => {
			const resolved = resolveEntryWrite(
				entry(1, t(1), { watchedAt: t(2), removedAt: t(3) }),
				entry(1, t(4), { removedAt: t(3) })
			);

			expect(isLive(resolved)).toBe(true);
			expect(resolved.addedAt).toBe(t(4));
			expect(resolved.watchedAt).toBeUndefined();
		});

		it('keeps the earlier stored addedAt for a live-vs-live write', () => {
			expect(resolveEntryWrite(entry(1, t(1)), entry(1, t(2), { watchedAt: t(3) }))).toMatchObject({
				addedAt: t(1),
				watchedAt: t(3),
			});
		});
	});
});
