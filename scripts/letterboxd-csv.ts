// Pure helpers for the Letterboxd scripts — no network or filesystem access,
// so these are the parts worth unit testing directly.

import { MOOD_AXES, type FilmTone, type MoodAxis, type WatchlistEntry } from '@/lib/watchlist';
import { normalizeTitle } from '@/lib/tmdb/normalize-title';

export type LetterboxdRow = {
	date: string;
	name: string;
	year: string;
	uri: string;
};

// Minimal RFC4180 tokenizer: quoted fields, embedded commas/newlines inside
// quotes, and "" as an escaped quote. Letterboxd titles routinely contain
// commas (e.g. "Paris, Texas"), so a naive split(',') would misalign columns.
function parseCsvRows(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let inQuotes = false;
	let i = 0;

	while (i < text.length) {
		const char = text[i];

		if (inQuotes) {
			if (char === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i += 2;
				} else {
					inQuotes = false;
					i += 1;
				}
			} else {
				field += char;
				i += 1;
			}
			continue;
		}

		if (char === '"') {
			inQuotes = true;
			i += 1;
		} else if (char === ',') {
			row.push(field);
			field = '';
			i += 1;
		} else if (char === '\r') {
			i += 1;
		} else if (char === '\n') {
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
			i += 1;
		} else {
			field += char;
			i += 1;
		}
	}

	if (field.length > 0 || row.length > 0) {
		row.push(field);
		rows.push(row);
	}

	return rows;
}

// Columns are matched by name (case-insensitively) rather than position, in
// case a future export reorders or adds columns.
function columnIndex(header: string[], name: string): number {
	return header.findIndex(h => h.trim().toLowerCase() === name);
}

// Letterboxd's watchlist.csv header is `Date,Name,Year,Letterboxd URI`.
export function parseLetterboxdWatchlistCsv(text: string): LetterboxdRow[] {
	const rows = parseCsvRows(text.trim()).filter(row => row.some(field => field !== ''));
	if (rows.length === 0) return [];

	const [header, ...dataRows] = rows;
	const dateIndex = columnIndex(header, 'date');
	const nameIndex = columnIndex(header, 'name');
	const yearIndex = columnIndex(header, 'year');
	const uriIndex = columnIndex(header, 'letterboxd uri');

	return dataRows.map(row => ({
		date: row[dateIndex] ?? '',
		name: row[nameIndex] ?? '',
		year: row[yearIndex] ?? '',
		uri: row[uriIndex] ?? '',
	}));
}

export type LetterboxdListRow = {
	position: number;
	name: string;
	year: string;
	uri: string;
	description: string;
};

// A saved "list" export (as opposed to watchlist.csv) wraps its film table in
// a preamble: a `Letterboxd list export vN` marker line, a one-row metadata
// table describing the list itself (Date,Name,Tags,URL,Description), and a
// blank line — before the film table, which has its own, differently-shaped
// header (`Position,Name,Year,URL,Description`, no per-film date). Rather
// than assume the preamble's exact shape, this scans for whichever row has a
// `position` column and treats everything after it as the film table.
export function parseLetterboxdListCsv(text: string): LetterboxdListRow[] {
	const rows = parseCsvRows(text.trim()).filter(row => row.some(field => field !== ''));
	const headerIndex = rows.findIndex(row => row.some(cell => cell.trim().toLowerCase() === 'position'));
	if (headerIndex === -1) return [];

	const header = rows[headerIndex];
	const dataRows = rows.slice(headerIndex + 1);
	const positionIndex = columnIndex(header, 'position');
	const nameIndex = columnIndex(header, 'name');
	const yearIndex = columnIndex(header, 'year');
	const uriIndex = columnIndex(header, 'url');
	const descriptionIndex = columnIndex(header, 'description');

	return dataRows.map(row => ({
		position: Number(row[positionIndex] ?? ''),
		name: row[nameIndex] ?? '',
		year: row[yearIndex] ?? '',
		uri: row[uriIndex] ?? '',
		description: row[descriptionIndex] ?? '',
	}));
}

// The list's own metadata header (Date,Name,Tags,URL,Description) is the
// only row with a `tags` column, so it can't be confused with either the
// watchlist header or the film-table header — both lack one. Returns null
// when absent (e.g. a flat watchlist.csv), so callers can fall back.
export function extractListDate(text: string): string | null {
	const rows = parseCsvRows(text.trim()).filter(row => row.some(field => field !== ''));
	const headerIndex = rows.findIndex(row => row.some(cell => cell.trim().toLowerCase() === 'tags'));
	if (headerIndex === -1) return null;

	const header = rows[headerIndex];
	const dataRow = rows[headerIndex + 1];
	if (!dataRow) return null;

	const dateIndex = columnIndex(header, 'date');
	return dataRow[dateIndex] ?? null;
}

// List exports have no per-film date (list order isn't add order), so this
// synthesizes one: position 1 gets referenceDate, each later position one
// day earlier — preserving list order as addedAt order once run through
// letterboxdDateToIso. Pure ms arithmetic off referenceDate.getTime(), so
// it's UTC-safe with no DST edge cases.
export function listRowToDate(position: number, referenceDate: Date): string {
	const ms = referenceDate.getTime() - (position - 1) * 24 * 60 * 60 * 1000;
	return new Date(ms).toISOString().slice(0, 10);
}

// Single entry point for the CLI: accepts either a watchlist.csv export or a
// saved list export and normalizes both to the same LetterboxdRow[] shape,
// so matching/scoring/genre-fetching downstream doesn't need to know which
// kind of export it's looking at.
export function parseLetterboxdCsv(text: string, referenceDate: Date = new Date()): LetterboxdRow[] {
	const listRows = parseLetterboxdListCsv(text);
	if (listRows.length === 0) return parseLetterboxdWatchlistCsv(text);

	const listDate = extractListDate(text);
	const anchor = listDate ? new Date(`${listDate}T12:00:00.000Z`) : referenceDate;

	return listRows.map(row => ({
		date: listRowToDate(row.position, anchor),
		name: row.name,
		year: row.year,
		uri: row.uri,
	}));
}

// Letterboxd's Date column is a bare YYYY-MM-DD (the day the film was added
// to the watchlist, no time-of-day) — pinned to noon UTC rather than
// midnight so rendering it in any local timezone can't roll it onto the
// adjacent day.
export function letterboxdDateToIso(date: string): string {
	return new Date(`${date}T12:00:00.000Z`).toISOString();
}

// Matches a row against entries already on the watchlist by normalized title
// and year, without a TMDB lookup. A missing year on either side matches any
// year. Returns null unless exactly one entry matches, so an ambiguous title
// falls through to a TMDB lookup instead of guessing.
export function findEntryForRow(row: LetterboxdRow, entries: WatchlistEntry[]): WatchlistEntry | null {
	const title = normalizeTitle(row.name);
	const year = Number(row.year) || null;
	const matches = entries.filter(entry =>
		normalizeTitle(entry.title) === title && (year === null || entry.year === null || entry.year === year)
	);
	return matches.length === 1 ? matches[0] : null;
}

export type TmdbFilmMatch = {
	id: number;
	title: string;
	release_year: string;
};

// Builds the WatchlistEntry the app itself would have produced for this
// film — same shape whether or not scoring/genre-fetching succeeded, so a
// toneless and/or genre-less entry is still a valid, addable watchlist row.
export function buildWatchlistEntry(params: {
	row: LetterboxdRow;
	match: TmdbFilmMatch;
	posterPath: string | null;
	tone?: FilmTone;
	genres?: string[];
	runtime?: number;
}): WatchlistEntry {
	const { row, match, posterPath, tone, genres, runtime } = params;
	// Number('') is 0, not NaN — guard explicitly so an empty release_year
	// (both the TMDB release_date and the CSV's own Year column absent)
	// reports as "no year" rather than the misleading year 0.
	const year = match.release_year.trim() === '' ? NaN : Number(match.release_year);

	return {
		filmId: match.id,
		title: match.title,
		year: Number.isFinite(year) ? year : null,
		posterPath,
		addedAt: letterboxdDateToIso(row.date),
		...(tone ? { tone } : {}),
		...(genres ? { genres } : {}),
		...(typeof runtime === 'number' ? { runtime } : {}),
	};
}

const MOOD_SCORES = [-2, -1, 0, 1, 2] as const;
const CONFIDENCE_LEVELS = ['high', 'medium', 'low'] as const;

export type DistributionSummary = {
	totalScored: number;
	axes: Record<MoodAxis, Record<(typeof MOOD_SCORES)[number], number>>;
	confidence: Record<(typeof CONFIDENCE_LEVELS)[number], number>;
};

// How the scored set actually landed on each axis and confidence level —
// this is what answers "do the filters hold up against real data": a
// heavily skewed axis or a large share of low confidence is a finding about
// the taxonomy or prompt, not a bug in this script.
export function buildDistributionSummary(entries: WatchlistEntry[]): DistributionSummary {
	const scored = entries.filter((entry): entry is WatchlistEntry & { tone: FilmTone } => Boolean(entry.tone));

	const axes = Object.fromEntries(
		MOOD_AXES.map(axis => [axis, Object.fromEntries(MOOD_SCORES.map(score => [score, 0]))])
	) as DistributionSummary['axes'];
	const confidence = Object.fromEntries(CONFIDENCE_LEVELS.map(level => [level, 0])) as DistributionSummary['confidence'];

	for (const entry of scored) {
		for (const axis of MOOD_AXES) {
			axes[axis][entry.tone[axis] as (typeof MOOD_SCORES)[number]] += 1;
		}
		confidence[entry.tone.confidence] += 1;
	}

	return { totalScored: scored.length, axes, confidence };
}
