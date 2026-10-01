// Developer-run maintenance script — NOT a user-facing feature.
//
// Takes an existing WatchlistEntry[] JSON file (e.g. output from
// import-letterboxd-watchlist.ts generated before genre/runtime backfill
// existed, or one where some TMDB fetches failed) and fills in `genres`
// and/or `runtime` for entries missing either, via the same TMDB call the
// app's own PUT-route backfill uses (lib/tmdb/film.ts's getFilmDetails) —
// one fetch per film covers both fields. Never touches tone, watchedAt, or
// any other field.
//
// Usage:
//   yarn apply-metadata path/to/watchlist.json [options]
//
// Options:
//   --output <path>    Where to write the updated WatchlistEntry[] JSON
//                       (default: <input>.with-metadata.json alongside the
//                       input — never overwrites the input by default).
//   --in-place         Overwrite the input file itself instead of writing a
//                       new one. Ignored if --output is also given.
//   --force            Refetch genres/runtime even for entries that already
//                       have them (default: only fill in what's missing —
//                       an entry with `genres: []` already counts as
//                       resolved, same as the app's own backfill).
//   --concurrency <n>  Concurrent TMDB calls in flight (default 4).
//   -h, --help         Show this help.
//
// IMPORTANT — sign-in interaction: same as import-letterboxd-watchlist.ts —
// loading the output into `cineflux:watchlist` in a signed-in browser's
// localStorage will merge it into that account's real DynamoDB watchlist on
// the next sign-in sync. Use a signed-out profile for testing.

import 'server-only';
import { parseArgs } from 'node:util';
import { readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getFilmDetails } from '@/lib/tmdb/film';
import type { WatchlistEntry } from '@/lib/watchlist';
import { retryOnThrow, runPool } from './task-pool';

const FETCH_RETRY_ATTEMPTS = 3;

const HELP_TEXT = `
Fill in genres and/or runtime on the entries of an existing watchlist JSON
file (a WatchlistEntry[]) that don't have them yet, via TMDB. Developer tool
only — not a user-facing feature.

Usage:
  yarn apply-metadata <path-to-watchlist.json> [options]

Options:
  --output <path>    Output path (default: <input>.with-metadata.json).
  --in-place         Overwrite the input file itself. Ignored if --output is given.
  --force            Refetch genres/runtime even for entries that already have them.
  --concurrency <n>  Concurrent TMDB calls in flight (default 4).
  -h, --help         Show this help.
`;

function parseCliArgs(argv: string[]) {
	const { values, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			output: { type: 'string' },
			'in-place': { type: 'boolean', default: false },
			force: { type: 'boolean', default: false },
			concurrency: { type: 'string', default: '4' },
			help: { type: 'boolean', short: 'h', default: false },
		},
	});

	return {
		help: values.help,
		inputPath: positionals[0],
		output: values.output,
		inPlace: values['in-place'],
		force: values.force,
		concurrency: Number(values.concurrency) || 4,
	};
}

function isWatchlistEntryArray(value: unknown): value is WatchlistEntry[] {
	return Array.isArray(value) && value.every(
		entry => entry !== null && typeof entry === 'object' && typeof (entry as { filmId: unknown }).filmId === 'number'
	);
}

// A film with genuinely zero TMDB genres already resolved to `genres: []`
// counts as done, same distinction the app's own PUT-route backfill makes —
// otherwise a zero-genre film would be refetched every run.
function needsGenres(entry: WatchlistEntry, force: boolean): boolean {
	return force || !entry.genres;
}

function needsRuntime(entry: WatchlistEntry, force: boolean): boolean {
	return force || typeof entry.runtime !== 'number';
}

function defaultOutputPath(inputPath: string): string {
	const ext = path.extname(inputPath);
	const base = inputPath.slice(0, inputPath.length - ext.length);
	return `${base}.with-metadata${ext}`;
}

async function main() {
	const args = parseCliArgs(process.argv.slice(2));

	if (args.help || !args.inputPath) {
		console.info(HELP_TEXT);
		process.exit(args.help ? 0 : 1);
	}

	const inputPath = path.resolve(args.inputPath);
	const raw = await readFile(inputPath, 'utf8');
	const parsed: unknown = JSON.parse(raw);
	if (!isWatchlistEntryArray(parsed)) {
		console.error(`${inputPath} does not contain a WatchlistEntry[] JSON array`);
		process.exit(1);
	}

	const entries = parsed;
	const targets = entries.filter(entry => needsGenres(entry, args.force) || needsRuntime(entry, args.force));
	console.info(
		`${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} loaded, ` +
		`${targets.length} need${targets.length === 1 ? 's' : ''} genres and/or runtime` +
		(args.force ? ' (--force: refetching all)' : '')
	);

	let genresFetched = 0;
	let runtimeFetched = 0;
	let failed = 0;
	let completed = 0;

	await runPool(targets, args.concurrency, async entry => {
		try {
			const details = await retryOnThrow(() => getFilmDetails(String(entry.filmId)), FETCH_RETRY_ATTEMPTS);
			if (needsGenres(entry, args.force)) {
				entry.genres = details.genres.map(genre => genre.name);
				genresFetched += 1;
			}
			if (needsRuntime(entry, args.force)) {
				entry.runtime = details.runtime;
				runtimeFetched += 1;
			}
		} catch (error) {
			failed += 1;
			console.error(`[apply-metadata] failed for filmId=${entry.filmId} ("${entry.title}"):`, error);
		} finally {
			completed += 1;
			console.info(`[${completed}/${targets.length}] genres=${genresFetched} runtime=${runtimeFetched} failed=${failed}`);
		}
	});

	const outputPath = args.output
		? path.resolve(args.output)
		: args.inPlace
			? inputPath
			: defaultOutputPath(inputPath);

	// Temp-file-then-rename so a crash mid-write can't leave a truncated,
	// unparseable file in place of (or alongside) the input.
	const tmpPath = `${outputPath}.tmp`;
	await writeFile(tmpPath, JSON.stringify(entries, null, 2));
	await rename(tmpPath, outputPath);

	console.info(
		`\nDone. ${genresFetched} genre set(s) and ${runtimeFetched} runtime(s) fetched, ${failed} film(s) failed (left as-is). ` +
		`Wrote ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} to ${outputPath}` +
		(outputPath === inputPath ? ' (overwrote the input file)' : '')
	);
}

main().catch(error => {
	console.error(error);
	process.exit(1);
});
