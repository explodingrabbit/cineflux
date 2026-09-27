// Pure helpers for the Letterboxd watchlist import script
// (./import-letterboxd-watchlist.ts) — no network or filesystem access, so
// these are the parts worth unit testing directly.

import { MOOD_AXES, type FilmTone, type MoodAxis, type WatchlistEntry } from '@/lib/watchlist';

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

// Letterboxd's watchlist.csv header is `Date,Name,Year,Letterboxd URI` — matched
// by name (case-insensitively) rather than position, in case a future export
// reorders or adds columns.
export function parseLetterboxdWatchlistCsv(text: string): LetterboxdRow[] {
	const rows = parseCsvRows(text.trim()).filter(row => row.some(field => field !== ''));
	if (rows.length === 0) return [];

	const [header, ...dataRows] = rows;
	const columnIndex = (name: string) => header.findIndex(h => h.trim().toLowerCase() === name);
	const dateIndex = columnIndex('date');
	const nameIndex = columnIndex('name');
	const yearIndex = columnIndex('year');
	const uriIndex = columnIndex('letterboxd uri');

	return dataRows.map(row => ({
		date: row[dateIndex] ?? '',
		name: row[nameIndex] ?? '',
		year: row[yearIndex] ?? '',
		uri: row[uriIndex] ?? '',
	}));
}

// Letterboxd's Date column is a bare YYYY-MM-DD (the day the film was added
// to the watchlist, no time-of-day) — pinned to noon UTC rather than
// midnight so rendering it in any local timezone can't roll it onto the
// adjacent day.
export function letterboxdDateToIso(date: string): string {
	return new Date(`${date}T12:00:00.000Z`).toISOString();
}

export type TmdbFilmMatch = {
	id: number;
	title: string;
	release_year: string;
};

// Builds the WatchlistEntry the app itself would have produced for this
// film — same shape whether or not scoring/genre-fetching succeeded, so a
// toneless and/or genre-less entry (see the "failed" reports) is still a
// valid, addable watchlist row.
export function buildWatchlistEntry(params: {
	row: LetterboxdRow;
	match: TmdbFilmMatch;
	posterPath: string | null;
	tone?: FilmTone;
	genres?: string[];
}): WatchlistEntry {
	const { row, match, posterPath, tone, genres } = params;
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
