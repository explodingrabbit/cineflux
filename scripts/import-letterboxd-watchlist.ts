// Developer-run stress-test data generator — NOT a user-facing feature.
//
// Takes a Letterboxd `watchlist.csv` export, matches each film to TMDB,
// scores it on the app's own mood axes, fetches its genres, and writes out
// a WatchlistEntry[] so the mood and genre filters can both be exercised
// against hundreds of real films instead of a handful of hand-picked ones.
// Reuses the app's own matching, scoring, and genre-fetching code (see the
// imports below) so the stress test is checking the real pipeline, not a
// copy of it.
//
// Usage:
//   yarn import:letterboxd path/to/watchlist.csv [options]
//
// Options:
//   --fresh              Ignore any existing progress file and start over.
//   --concurrency <n>     Concurrent films in flight (default 4). TMDB's
//                         limit is far higher than this; OpenAI rate limits
//                         and cost visibility are the actual constraint.
//   --output <path>       Where to write the resulting WatchlistEntry[] JSON
//                         (default: scripts/.letterboxd-import/<csv name>.watchlist.json).
//   --progress <path>     Progress/resume file (default: scripts/.letterboxd-import/<csv name>.progress.json).
//   --dynamodb            Write entries directly to DynamoDB instead of a JSON file.
//   --user-id <id>        Required with --dynamodb — the userId to write under.
//                         Use an obviously fake id (e.g. test-letterboxd-import),
//                         never a real account's id.
//   -h, --help             Show this help.
//
// IMPORTANT — sign-in interaction: if you load the JSON output into
// `cineflux:watchlist` in localStorage in a browser that is (or later
// becomes) signed in, the sign-in sync will MERGE it into that account's
// real DynamoDB watchlist (union by filmId, earliest addedAt wins, tone and
// genres carried across) — putting hundreds of test films into a real
// account. Use a signed-out browser profile or a throwaway sign-in for the
// JSON mode, or use --dynamodb with a fake --user-id instead.

import 'server-only';
import { parseArgs } from 'node:util';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveTitleToTmdb } from '@/lib/tmdb/resolve';
import { searchFilms } from '@/lib/tmdb/search';
import { getFilmDetails } from '@/lib/tmdb/film';
import { scoreFilmTone } from '@/lib/watchlist/tone';
import { putWatchlistEntry } from '@/lib/watchlist/db';
import type { WatchlistEntry } from '@/lib/watchlist';
import {
	buildDistributionSummary,
	buildWatchlistEntry,
	parseLetterboxdWatchlistCsv,
	type LetterboxdRow,
} from './letterboxd-csv';

const MATCH_RETRY_ATTEMPTS = 3;
const SCORE_RETRY_ATTEMPTS = 3;
const GENRE_RETRY_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 750;

const HELP_TEXT = `
Import a Letterboxd watchlist CSV export into a mood-scored, genre-tagged Cineflux
WatchlistEntry[], for stress-testing the mood and genre filters against real data.
Developer tool only — not a user-facing import feature.

Usage:
  yarn import:letterboxd <path-to-watchlist.csv> [options]

Options:
  --fresh              Ignore any existing progress file and start over.
  --concurrency <n>    Concurrent films in flight (default 4).
  --output <path>      Output JSON path (default: scripts/.letterboxd-import/<csv name>.watchlist.json).
  --progress <path>    Progress/resume file (default: scripts/.letterboxd-import/<csv name>.progress.json).
  --dynamodb           Write entries directly to DynamoDB instead of a JSON file.
  --user-id <id>       Required with --dynamodb — a clearly fake userId (e.g. test-letterboxd-import).
  -h, --help           Show this help.

IMPORTANT: loading the JSON output into a signed-in browser's localStorage will merge
it into that account's real watchlist on the next sign-in sync. Use a signed-out
profile, or --dynamodb with a fake --user-id, to avoid polluting a real account.
`;

function sleep(ms: number): Promise<void> {
	return new Promise(resolve => setTimeout(resolve, ms));
}

async function retryUntil<T>(fn: () => Promise<T>, isAcceptable: (result: T) => boolean, attempts: number): Promise<T> {
	let result = await fn();
	for (let attempt = 1; attempt < attempts && !isAcceptable(result); attempt++) {
		await sleep(RETRY_BASE_DELAY_MS * attempt);
		result = await fn();
	}
	return result;
}

async function retryOnThrow<T>(fn: () => Promise<T>, attempts: number): Promise<T> {
	let lastError: unknown;
	for (let attempt = 0; attempt < attempts; attempt++) {
		try {
			return await fn();
		} catch (error) {
			lastError = error;
			if (attempt < attempts - 1) await sleep(RETRY_BASE_DELAY_MS * (attempt + 1));
		}
	}
	throw lastError;
}

async function runPool<T>(items: T[], concurrency: number, worker: (item: T) => Promise<void>): Promise<void> {
	let nextIndex = 0;
	async function runWorker() {
		while (nextIndex < items.length) {
			const item = items[nextIndex++];
			await worker(item);
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, runWorker));
}

// --- Progress store -----------------------------------------------------
//
// Keyed by Letterboxd URI. Persisted to disk after every completed film
// (never batched to the end) — a crash or Ctrl-C at film 600 must not lose
// the first 599 scores, since each is a paid OpenAI call. Writes are
// chained through one promise so concurrent workers can't interleave two
// writes of the same file, and each write lands via a temp-file rename so a
// crash mid-write can't leave a truncated, unparseable progress file.

type ProgressOutcome =
	| { status: 'ok'; uri: string; name: string; year: string; entry: WatchlistEntry; toneFailed: boolean; genresFailed: boolean }
	| { status: 'unmatched'; uri: string; name: string; year: string; diagnosis: string };

class ProgressStore {
	private writeChain: Promise<void> = Promise.resolve();

	private constructor(private readonly filePath: string, private readonly data: Map<string, ProgressOutcome>) {}

	static async load(filePath: string, fresh: boolean): Promise<ProgressStore> {
		if (fresh) return new ProgressStore(filePath, new Map());
		try {
			const raw = await readFile(filePath, 'utf8');
			const parsed = JSON.parse(raw) as Record<string, ProgressOutcome>;
			return new ProgressStore(filePath, new Map(Object.entries(parsed)));
		} catch {
			return new ProgressStore(filePath, new Map());
		}
	}

	has(uri: string): boolean {
		return this.data.has(uri);
	}

	values(): ProgressOutcome[] {
		return [...this.data.values()];
	}

	get size(): number {
		return this.data.size;
	}

	async record(outcome: ProgressOutcome): Promise<void> {
		this.data.set(outcome.uri, outcome);
		this.writeChain = this.writeChain.then(() => this.persist());
		await this.writeChain;
	}

	private async persist(): Promise<void> {
		const serialized = JSON.stringify(Object.fromEntries(this.data), null, 2);
		const tmpPath = `${this.filePath}.tmp`;
		await writeFile(tmpPath, serialized);
		await rename(tmpPath, this.filePath);
	}
}

// --- Cost tracking --------------------------------------------------------
//
// scoreFilmTone doesn't return usage/cost — it only logs a line via
// logCompletionCost (lib/openai/client.ts), and changing its signature is
// out of scope (it's shared, load-bearing code). The per-film cost lines
// already print "for free" as a side effect of calling it; this intercepts
// console.info to parse the running total out of them, rather than
// duplicating OpenAI usage accounting in the script.
const SCORE_LOG_PATTERN = /^\[watchlist-tone] scored .* in \d+ms, (.+)$/;

function installCostTracker() {
	let totalCost = 0;
	let scoredCalls = 0;
	let unknownCostCalls = 0;
	const originalInfo = console.info.bind(console);

	console.info = (...args: unknown[]) => {
		originalInfo(...args);
		const line = args.map(String).join(' ');
		const match = line.match(SCORE_LOG_PATTERN);
		if (!match) return;

		scoredCalls += 1;
		const costLabel = match[1];
		const costMatch = costLabel.match(/^~\$([0-9.]+)$/);
		if (costMatch) {
			totalCost += Number(costMatch[1]);
		} else {
			unknownCostCalls += 1;
		}
	};

	return {
		restore: () => { console.info = originalInfo; },
		summary: () => ({ totalCost, scoredCalls, unknownCostCalls }),
	};
}

// --- Pipeline --------------------------------------------------------------

async function resolvePosterPath(title: string, year: string, tmdbId: number): Promise<string | null> {
	const data = await searchFilms({ query: title, year }).catch(() => null);
	return data?.results?.find(result => result.id === tmdbId)?.poster_path ?? null;
}

// resolveTitleToTmdb swallows every TMDB error into the same `null` as a
// genuine "no such film" (the "silent null" problem — see the plan). A run
// where every single film goes unmatched, including unambiguous titles, is
// a strong sign the real cause is a systemic failure (bad TMDB token,
// broken AWS/SSM credentials, network) rather than hundreds of individual
// misses — so once the retries are exhausted, make one more un-swallowed
// call ourselves purely to report *why* it failed, without touching
// resolve.ts's own error handling.
async function diagnoseUnmatched(title: string, year: string): Promise<string> {
	try {
		const data = await searchFilms({ query: title, year });
		const count = data?.results?.length ?? 0;
		return count === 0
			? 'TMDB search succeeded but returned 0 results (likely a genuine miss)'
			: `TMDB search succeeded with ${count} result(s), but none matched by normalized title`;
	} catch (error) {
		return `TMDB search threw: ${error instanceof Error ? error.message : String(error)}`;
	}
}

type Counters = {
	matched: number;
	unmatched: number;
	scored: number;
	scoringFailed: number;
	genresFetched: number;
	genresFailed: number;
	skipped: number;
};

async function processRow(row: LetterboxdRow, progress: ProgressStore, counters: Counters): Promise<void> {
	if (progress.has(row.uri)) {
		counters.skipped += 1;
		return;
	}

	const match = await retryUntil(() => resolveTitleToTmdb(row.name, row.year), result => result !== null, MATCH_RETRY_ATTEMPTS);
	if (!match) {
		counters.unmatched += 1;
		const diagnosis = await diagnoseUnmatched(row.name, row.year).catch(
			error => `diagnostic call itself failed: ${error instanceof Error ? error.message : String(error)}`
		);
		await progress.record({ status: 'unmatched', uri: row.uri, name: row.name, year: row.year, diagnosis });
		return;
	}
	counters.matched += 1;

	const posterPath = await resolvePosterPath(match.title, match.release_year, match.id);

	let tone;
	let toneFailed = false;
	try {
		tone = await retryOnThrow(() => scoreFilmTone(match.title, Number(match.release_year) || null), SCORE_RETRY_ATTEMPTS);
		counters.scored += 1;
	} catch (error) {
		toneFailed = true;
		counters.scoringFailed += 1;
		console.error(`[letterboxd-import] scoring failed for "${row.name}" (${row.uri}):`, error);
	}

	let genres;
	let genresFailed = false;
	try {
		const details = await retryOnThrow(() => getFilmDetails(String(match.id)), GENRE_RETRY_ATTEMPTS);
		genres = details.genres.map(genre => genre.name);
		counters.genresFetched += 1;
	} catch (error) {
		genresFailed = true;
		counters.genresFailed += 1;
		console.error(`[letterboxd-import] genre fetch failed for "${row.name}" (${row.uri}):`, error);
	}

	const entry = buildWatchlistEntry({ row, match, posterPath, tone, genres });
	await progress.record({ status: 'ok', uri: row.uri, name: row.name, year: row.year, entry, toneFailed, genresFailed });
}

// --- CLI ---------------------------------------------------------------

function parseCliArgs(argv: string[]) {
	const { values, positionals } = parseArgs({
		args: argv,
		allowPositionals: true,
		options: {
			fresh: { type: 'boolean', default: false },
			concurrency: { type: 'string', default: '4' },
			output: { type: 'string' },
			progress: { type: 'string' },
			dynamodb: { type: 'boolean', default: false },
			'user-id': { type: 'string' },
			help: { type: 'boolean', short: 'h', default: false },
		},
	});

	return {
		help: values.help,
		csvPath: positionals[0],
		fresh: values.fresh,
		concurrency: Number(values.concurrency) || 4,
		output: values.output,
		progress: values.progress,
		dynamodb: values.dynamodb,
		userId: values['user-id'],
	};
}

const DEFAULT_DIR = path.join(process.cwd(), 'scripts', '.letterboxd-import');

function defaultPathsFor(csvPath: string) {
	const base = path.basename(csvPath, path.extname(csvPath));
	return {
		output: path.join(DEFAULT_DIR, `${base}.watchlist.json`),
		progress: path.join(DEFAULT_DIR, `${base}.progress.json`),
	};
}

function printDistributionSummary(entries: WatchlistEntry[]) {
	const summary = buildDistributionSummary(entries);
	console.info(`\nTone distribution across ${summary.totalScored} scored film(s):`);
	console.table(summary.axes);
	console.info('Confidence:', summary.confidence);
}

async function main() {
	const args = parseCliArgs(process.argv.slice(2));

	if (args.help || !args.csvPath) {
		console.info(HELP_TEXT);
		process.exit(args.help ? 0 : 1);
	}

	if (args.dynamodb && !args.userId) {
		console.error('--dynamodb requires --user-id <a clearly fake id>');
		process.exit(1);
	}

	const csvPath = path.resolve(args.csvPath);
	const defaults = defaultPathsFor(csvPath);
	const outputPath = args.output ? path.resolve(args.output) : defaults.output;
	const progressPath = args.progress ? path.resolve(args.progress) : defaults.progress;
	await mkdir(path.dirname(progressPath), { recursive: true });
	await mkdir(path.dirname(outputPath), { recursive: true });

	const csvText = await readFile(csvPath, 'utf8');
	const rows = parseLetterboxdWatchlistCsv(csvText);
	console.info(`Loaded ${rows.length} film(s) from ${csvPath}`);

	const progress = await ProgressStore.load(progressPath, args.fresh);
	if (progress.size > 0) {
		console.info(`Resuming from ${progressPath} (${progress.size} film(s) already processed)`);
	}

	const costTracker = installCostTracker();
	const counters: Counters = {
		matched: 0, unmatched: 0, scored: 0, scoringFailed: 0, genresFetched: 0, genresFailed: 0, skipped: 0,
	};
	let completed = 0;

	await runPool(rows, args.concurrency, async row => {
		await processRow(row, progress, counters);
		completed += 1;
		console.info(
			`[${completed}/${rows.length}] matched=${counters.matched} unmatched=${counters.unmatched} ` +
			`scored=${counters.scored} scoringFailed=${counters.scoringFailed} ` +
			`genresFetched=${counters.genresFetched} genresFailed=${counters.genresFailed} skipped=${counters.skipped}`
		);
	});

	costTracker.restore();

	const outcomes = progress.values();
	const entries = outcomes.filter((o): o is Extract<ProgressOutcome, { status: 'ok' }> => o.status === 'ok').map(o => o.entry);
	const unmatched = outcomes.filter((o): o is Extract<ProgressOutcome, { status: 'unmatched' }> => o.status === 'unmatched');
	const scoringFailed = outcomes.filter((o): o is Extract<ProgressOutcome, { status: 'ok' }> => o.status === 'ok' && o.toneFailed);
	const genresFailed = outcomes.filter((o): o is Extract<ProgressOutcome, { status: 'ok' }> => o.status === 'ok' && o.genresFailed);

	console.info(`\nDone. ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} total (including resumed).`);

	if (unmatched.length > 0) {
		console.info(`\n${unmatched.length} unmatched film(s):`);
		for (const item of unmatched) console.info(`  - ${item.name} (${item.year}) — ${item.uri} [${item.diagnosis ?? 'no diagnosis (from a run before this was added — re-run with --fresh)'}]`);
	}

	if (scoringFailed.length > 0) {
		console.info(`\n${scoringFailed.length} film(s) matched but not scored (kept, tone omitted):`);
		for (const item of scoringFailed) console.info(`  - ${item.name} (${item.year}) — ${item.uri}`);
	}

	if (genresFailed.length > 0) {
		console.info(`\n${genresFailed.length} film(s) matched but genres not fetched (kept, genres omitted):`);
		for (const item of genresFailed) console.info(`  - ${item.name} (${item.year}) — ${item.uri}`);
	}

	const cost = costTracker.summary();
	console.info(
		`\nScoring cost: ~$${cost.totalCost.toFixed(4)} total across ${cost.scoredCalls} call(s)` +
		(cost.scoredCalls > 0 ? `, ~$${(cost.totalCost / cost.scoredCalls).toFixed(5)} average` : '') +
		(cost.unknownCostCalls > 0 ? ` (${cost.unknownCostCalls} call(s) had unknown cost — model missing from the pricing table)` : '')
	);

	printDistributionSummary(entries);

	if (args.dynamodb) {
		console.info(`\nWriting ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} to DynamoDB under userId="${args.userId}"...`);
		let written = 0;
		let failed = 0;
		await runPool(entries, args.concurrency, async entry => {
			try {
				await putWatchlistEntry(args.userId!, entry);
				written += 1;
			} catch (error) {
				failed += 1;
				console.error(`[letterboxd-import] failed to write filmId=${entry.filmId} ("${entry.title}"):`, error);
			}
		});
		console.info(`Wrote ${written} entr${written === 1 ? 'y' : 'ies'} to DynamoDB (${failed} failed).`);
	} else {
		await writeFile(outputPath, JSON.stringify(entries, null, 2));
		console.info(`\nWrote ${entries.length} entr${entries.length === 1 ? 'y' : 'ies'} to ${outputPath}`);
	}

	console.info(
		'\n⚠ If you load this JSON into `cineflux:watchlist` in a browser that is (or later becomes) signed in, ' +
		'the sign-in sync will merge it into that account\'s REAL watchlist. Use a signed-out profile or a ' +
		'throwaway sign-in, or re-run with --dynamodb and a fake --user-id.'
	);
}

main().catch(error => {
	console.error(error);
	process.exit(1);
});
