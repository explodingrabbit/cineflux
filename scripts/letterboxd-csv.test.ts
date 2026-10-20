import { describe, expect, it } from 'vitest';
import {
	buildDistributionSummary,
	buildWatchlistEntry,
	extractListDate,
	findEntryForRow,
	letterboxdDateToIso,
	listRowToDate,
	parseLetterboxdCsv,
	parseLetterboxdListCsv,
	parseLetterboxdWatchlistCsv,
	type TmdbFilmMatch,
} from './letterboxd-csv';
import type { FilmTone, WatchlistEntry } from '@/lib/watchlist';

// Reproduces the real shape of a Letterboxd "list" export: a version marker
// line, a one-row metadata table about the list itself, a blank line, then
// the film table — as opposed to watchlist.csv's flat table.
const LIST_EXPORT_FIXTURE = [
	'Letterboxd list export v7',
	'Date,Name,Tags,URL,Description',
	"2025-07-09,Ben's list,,https://boxd.it/KAvNg,",
	'',
	'Position,Name,Year,URL,Description',
	'1,Hardware,1990,https://boxd.it/1Uas,',
	'2,"Silent Night, Deadly Night Part 2",1987,https://boxd.it/CZK,',
	'3,Suspiria,1977,https://boxd.it/1SNW,',
].join('\n');

describe('parseLetterboxdWatchlistCsv', () => {
	it('parses plain rows in header order', () => {
		const csv = [
			'Date,Name,Year,Letterboxd URI',
			'2024-01-15,Mad Max: Fury Road,2015,https://letterboxd.com/film/mad-max-fury-road/',
		].join('\n');

		expect(parseLetterboxdWatchlistCsv(csv)).toEqual([
			{
				date: '2024-01-15',
				name: 'Mad Max: Fury Road',
				year: '2015',
				uri: 'https://letterboxd.com/film/mad-max-fury-road/',
			},
		]);
	});

	it('handles a quoted title containing a comma', () => {
		const csv = [
			'Date,Name,Year,Letterboxd URI',
			'2024-02-01,"Paris, Texas",1984,https://letterboxd.com/film/paris-texas/',
		].join('\n');

		expect(parseLetterboxdWatchlistCsv(csv)[0].name).toBe('Paris, Texas');
	});

	it('unescapes a doubled quote inside a quoted field', () => {
		const csv = [
			'Date,Name,Year,Letterboxd URI',
			'2024-02-01,"She""s the One",1996,https://letterboxd.com/film/shes-the-one/',
		].join('\n');

		expect(parseLetterboxdWatchlistCsv(csv)[0].name).toBe('She"s the One');
	});

	it('matches columns by header name, not position', () => {
		const csv = [
			'Letterboxd URI,Date,Year,Name',
			'https://letterboxd.com/film/heat/,2024-03-01,1995,Heat',
		].join('\n');

		expect(parseLetterboxdWatchlistCsv(csv)[0]).toEqual({
			date: '2024-03-01',
			name: 'Heat',
			year: '1995',
			uri: 'https://letterboxd.com/film/heat/',
		});
	});

	it('handles CRLF line endings', () => {
		const csv = 'Date,Name,Year,Letterboxd URI\r\n2024-01-01,Heat,1995,https://letterboxd.com/film/heat/\r\n';

		expect(parseLetterboxdWatchlistCsv(csv)).toHaveLength(1);
	});

	it('returns [] for an empty file', () => {
		expect(parseLetterboxdWatchlistCsv('')).toEqual([]);
	});

	it('returns [] for a header-only file', () => {
		expect(parseLetterboxdWatchlistCsv('Date,Name,Year,Letterboxd URI\n')).toEqual([]);
	});
});

describe('letterboxdDateToIso', () => {
	it('converts a bare date to an ISO timestamp pinned to noon UTC', () => {
		expect(letterboxdDateToIso('2024-06-15')).toBe('2024-06-15T12:00:00.000Z');
	});
});

describe('parseLetterboxdListCsv', () => {
	it('parses film rows out of the full preamble fixture', () => {
		expect(parseLetterboxdListCsv(LIST_EXPORT_FIXTURE)).toEqual([
			{ position: 1, name: 'Hardware', year: '1990', uri: 'https://boxd.it/1Uas', description: '' },
			{ position: 2, name: 'Silent Night, Deadly Night Part 2', year: '1987', uri: 'https://boxd.it/CZK', description: '' },
			{ position: 3, name: 'Suspiria', year: '1977', uri: 'https://boxd.it/1SNW', description: '' },
		]);
	});

	it('returns [] for plain watchlist-format text', () => {
		const csv = 'Date,Name,Year,Letterboxd URI\n2024-01-15,Heat,1995,https://letterboxd.com/film/heat/';
		expect(parseLetterboxdListCsv(csv)).toEqual([]);
	});
});

describe('extractListDate', () => {
	it('reads the date out of the metadata row in the fixture', () => {
		expect(extractListDate(LIST_EXPORT_FIXTURE)).toBe('2025-07-09');
	});

	it('returns null for plain watchlist-format text', () => {
		const csv = 'Date,Name,Year,Letterboxd URI\n2024-01-15,Heat,1995,https://letterboxd.com/film/heat/';
		expect(extractListDate(csv)).toBeNull();
	});
});

describe('listRowToDate', () => {
	const referenceDate = new Date('2025-07-09T12:00:00.000Z');

	it('gives position 1 the reference date', () => {
		expect(listRowToDate(1, referenceDate)).toBe('2025-07-09');
	});

	it('steps back one UTC day per later position', () => {
		expect(listRowToDate(2, referenceDate)).toBe('2025-07-08');
		expect(listRowToDate(3, referenceDate)).toBe('2025-07-07');
	});
});

describe('parseLetterboxdCsv', () => {
	it('parses a list export, anchored at the fixture\'s own list date', () => {
		expect(parseLetterboxdCsv(LIST_EXPORT_FIXTURE, new Date('2099-01-01T12:00:00.000Z'))).toEqual([
			{ date: '2025-07-09', name: 'Hardware', year: '1990', uri: 'https://boxd.it/1Uas' },
			{ date: '2025-07-08', name: 'Silent Night, Deadly Night Part 2', year: '1987', uri: 'https://boxd.it/CZK' },
			{ date: '2025-07-07', name: 'Suspiria', year: '1977', uri: 'https://boxd.it/1SNW' },
		]);
	});

	it('delegates to parseLetterboxdWatchlistCsv for watchlist-format text', () => {
		const csv = 'Date,Name,Year,Letterboxd URI\n2024-01-15,Heat,1995,https://letterboxd.com/film/heat/';
		expect(parseLetterboxdCsv(csv)).toEqual(parseLetterboxdWatchlistCsv(csv));
	});
});

describe('buildWatchlistEntry', () => {
	const row = { date: '2024-06-15', name: 'Heat', year: '1995', uri: 'https://letterboxd.com/film/heat/' };
	const match: TmdbFilmMatch = { id: 949, title: 'Heat', release_year: '1995' };

	it('builds an entry without a tone field when no tone is given', () => {
		const entry = buildWatchlistEntry({ row, match, posterPath: '/heat.jpg' });

		expect(entry).toEqual({
			filmId: 949,
			title: 'Heat',
			year: 1995,
			posterPath: '/heat.jpg',
			addedAt: '2024-06-15T12:00:00.000Z',
		});
		expect('tone' in entry).toBe(false);
	});

	it('includes the tone when one is given', () => {
		const tone: FilmTone = { energy: 1, impact: -1, world: -2, stimulus: 0, tone: -1, logic: -1, confidence: 'high' };
		const entry = buildWatchlistEntry({ row, match, posterPath: null, tone });

		expect(entry.tone).toEqual(tone);
		expect(entry.posterPath).toBeNull();
	});

	it('builds an entry without a genres field when no genres are given', () => {
		const entry = buildWatchlistEntry({ row, match, posterPath: '/heat.jpg' });

		expect('genres' in entry).toBe(false);
	});

	it('includes genres when given', () => {
		const entry = buildWatchlistEntry({ row, match, posterPath: null, genres: ['Crime', 'Drama'] });

		expect(entry.genres).toEqual(['Crime', 'Drama']);
	});

	it('falls back to a null year when the matched release_year is not numeric', () => {
		const entry = buildWatchlistEntry({ row, match: { ...match, release_year: 'unknown' }, posterPath: null });

		expect(entry.year).toBeNull();
	});

	it('falls back to a null year (not 0) when release_year is empty', () => {
		const entry = buildWatchlistEntry({ row, match: { ...match, release_year: '' }, posterPath: null });

		expect(entry.year).toBeNull();
	});
});

describe('buildDistributionSummary', () => {
	const baseTone: FilmTone = { energy: 0, impact: 0, world: 0, stimulus: 0, tone: 0, logic: 0, confidence: 'high' };

	const entry = (tone?: FilmTone): WatchlistEntry => ({
		filmId: Math.random(),
		title: 'Film',
		year: 2020,
		posterPath: null,
		addedAt: '2024-01-01T00:00:00.000Z',
		...(tone ? { tone } : {}),
	});

	it('counts only entries that have a tone', () => {
		const summary = buildDistributionSummary([entry(baseTone), entry(undefined)]);
		expect(summary.totalScored).toBe(1);
	});

	it('buckets each axis score independently', () => {
		const summary = buildDistributionSummary([
			entry({ ...baseTone, energy: 2 }),
			entry({ ...baseTone, energy: 2 }),
			entry({ ...baseTone, energy: -1 }),
		]);

		expect(summary.axes.energy).toEqual({ '-2': 0, '-1': 1, '0': 0, '1': 0, '2': 2 });
		// An axis that never appears in the input still reports every bucket
		// (all zero) rather than omitting it, so a skew is visible either way.
		expect(summary.axes.impact).toEqual({ '-2': 0, '-1': 0, '0': 3, '1': 0, '2': 0 });
	});

	it('counts confidence levels across the scored set', () => {
		const summary = buildDistributionSummary([
			entry({ ...baseTone, confidence: 'high' }),
			entry({ ...baseTone, confidence: 'low' }),
			entry({ ...baseTone, confidence: 'low' }),
		]);

		expect(summary.confidence).toEqual({ high: 1, medium: 0, low: 2 });
	});

	it('returns all-zero buckets for an empty input', () => {
		const summary = buildDistributionSummary([]);
		expect(summary.totalScored).toBe(0);
		expect(summary.axes.energy).toEqual({ '-2': 0, '-1': 0, '0': 0, '1': 0, '2': 0 });
	});
});

describe('findEntryForRow', () => {
	const watchlistEntry = (filmId: number, title: string, year: number | null): WatchlistEntry => ({
		filmId, title, year, posterPath: null, addedAt: '2024-01-01T12:00:00.000Z',
	});
	const row = (name: string, year: string) => ({ date: '2024-05-01', name, year, uri: 'https://boxd.it/x' });

	it('matches on normalized title and year', () => {
		const entries = [watchlistEntry(1, 'The Thing', 1982), watchlistEntry(2, 'Alien', 1979)];
		expect(findEntryForRow(row('thing', '1982'), entries)?.filmId).toBe(1);
	});

	it('does not match the same title from a different year', () => {
		expect(findEntryForRow(row('The Thing', '2011'), [watchlistEntry(1, 'The Thing', 1982)])).toBeNull();
	});

	it('matches any year when the row has none', () => {
		expect(findEntryForRow(row('The Thing', ''), [watchlistEntry(1, 'The Thing', 1982)])?.filmId).toBe(1);
	});

	it('returns null when more than one entry matches', () => {
		const entries = [watchlistEntry(1, 'The Thing', 1982), watchlistEntry(2, 'The Thing', 2011)];
		expect(findEntryForRow(row('The Thing', ''), entries)).toBeNull();
	});
});
