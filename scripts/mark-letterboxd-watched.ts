// Developer-run maintenance script — NOT a user-facing feature.
//
// Takes a Letterboxd export of films already seen (watched.csv, diary.csv or
// ratings.csv) and marks each one that's on the given account's watchlist as
// watched, dated from the export. Films not on the watchlist are reported and
// left alone. Makes no OpenAI calls; TMDB is only consulted for rows whose
// title and year don't match a watchlist entry directly.

import 'server-only';
import { parseArgs } from 'node:util';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveTitleToTmdb } from '@/lib/tmdb/resolve';
import { queryWatchlistEntries, writeResolvedWatchlistEntry } from '@/lib/watchlist/db';
import { isLive, timestampAfter } from '@/lib/watchlist/merge';
import type { WatchlistEntry } from '@/lib/watchlist';
import { findEntryForRow, letterboxdDateToIso, parseLetterboxdCsv, type LetterboxdRow } from './letterboxd-csv';
import { runPool } from './task-pool';

const HELP_TEXT = `
Mark every film in a Letterboxd watched/diary/ratings CSV export as watched on
an account's Cineflux watchlist, in DynamoDB. Films that aren't on the
watchlist are listed and skipped. Developer tool only — not a user-facing feature.

Usage:
  yarn mark-watched:letterboxd <path-to-watched.csv> --user-id <cognito sub> [options]

Options:
  --user-id <id>       The account's Cognito user sub (its userId in the Watchlists table).
  --dry-run            Report what would be marked without writing anything.
  --concurrency <n>    Concurrent films in flight (default 4).
  -h, --help           Show this help.
`;

function parseCliArgs(argv: string[]) {
	const { values, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			'user-id': { type: 'string' },
			'dry-run': { type: 'boolean', default: false },
			concurrency: { type: 'string', default: '4' },
			help: { type: 'boolean', short: 'h', default: false },
		},
	});

	return {
		help: values.help,
		csvPath: positionals[0],
		userId: values['user-id'],
		dryRun: values['dry-run'],
		concurrency: Number(values.concurrency) || 4,
	};
}

async function findEntry(row: LetterboxdRow, entries: WatchlistEntry[]): Promise<WatchlistEntry | null> {
	const local = findEntryForRow(row, entries);
	if (local) return local;
	const match = await resolveTitleToTmdb(row.name, row.year);
	if (!match) return null;
	return entries.find(entry => entry.filmId === match.id) ?? null;
}

// A watch dated at or before the film's latest removal counts as belonging to
// its previous time on the list and would be dropped by the merge, so it's
// nudged just past the removal instead.
function watchedAtFor(row: LetterboxdRow, entry: WatchlistEntry): string {
	const watchedAt = row.date ? letterboxdDateToIso(row.date) : new Date().toISOString();
	return entry.removedAt ? timestampAfter(watchedAt, entry.removedAt) : watchedAt;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

async function main() {
	const args = parseCliArgs(process.argv.slice(2));

	if (args.help || !args.csvPath || !args.userId) {
		console.info(HELP_TEXT);
		process.exit(args.help ? 0 : 1);
	}
	const userId = args.userId;

	const csvPath = path.resolve(args.csvPath);
	const rows = parseLetterboxdCsv(await readFile(csvPath, 'utf8'));
	console.info(`Loaded ${plural(rows.length, 'film', 'films')} from ${csvPath}`);

	const entries = (await queryWatchlistEntries(userId)).filter(isLive);
	console.info(`userId="${userId}" has ${plural(entries.length, 'film', 'films')} on their watchlist`);
	if (entries.length === 0) {
		console.error('Nothing to mark — check the --user-id is the account\'s Cognito sub.');
		process.exit(1);
	}

	const marked: string[] = [];
	const alreadyWatched: string[] = [];
	const notOnWatchlist: string[] = [];
	const failed: string[] = [];
	const seenFilmIds = new Set<number>();
	let completed = 0;

	await runPool(rows, args.concurrency, async row => {
		const label = `${row.name} (${row.year})`;
		try {
			const entry = await findEntry(row, entries);
			if (!entry) {
				notOnWatchlist.push(label);
			} else if (entry.watchedAt || seenFilmIds.has(entry.filmId)) {
				alreadyWatched.push(label);
			} else {
				seenFilmIds.add(entry.filmId);
				if (!args.dryRun) {
					await writeResolvedWatchlistEntry(
						userId,
						entry.filmId,
						current => {
							if (!current) throw new Error(`filmId=${entry.filmId} has no row`);
							if (!isLive(current) || current.watchedAt) return current;
							return { ...current, watchedAt: watchedAtFor(row, current) };
						},
						{ existing: entry }
					);
				}
				marked.push(label);
			}
		} catch (error) {
			failed.push(label);
			console.error(`[mark-watched] failed for "${label}" (${row.uri}):`, error);
		}
		completed += 1;
		console.info(
			`[${completed}/${rows.length}] marked=${marked.length} alreadyWatched=${alreadyWatched.length} ` +
			`notOnWatchlist=${notOnWatchlist.length} failed=${failed.length}`
		);
	});

	if (marked.length > 0) {
		console.info(`\n${args.dryRun ? 'Would mark' : 'Marked'} ${plural(marked.length, 'film', 'films')} as watched:`);
		for (const label of marked) console.info(`  - ${label}`);
	}
	if (failed.length > 0) {
		console.info(`\n${plural(failed.length, 'film', 'films')} failed (left as-is):`);
		for (const label of failed) console.info(`  - ${label}`);
	}
	console.info(
		`\nDone. ${plural(marked.length, 'film', 'films')} ${args.dryRun ? 'would be ' : ''}marked watched, ` +
		`${alreadyWatched.length} already watched, ${notOnWatchlist.length} not on the watchlist, ${failed.length} failed.`
	);
}

main().catch(error => {
	console.error(error);
	process.exit(1);
});
