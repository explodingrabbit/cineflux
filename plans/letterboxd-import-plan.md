# Cineflux: Letterboxd watchlist import script (mood filter stress test) — implementation plan

Standalone handoff plan. It does not assume access to the live codebase beyond what is described here, so check the current shape of the modules named below before starting. Written against the `watchlist-mood-filter` branch, which is where the mood scoring code lives; it is not on `main`.

## Goal

A local, developer-run script that takes a Letterboxd watchlist CSV export and produces a large, realistic, mood-scored watchlist for Cineflux, so the mood filters can be tested against hundreds of real films instead of a handful of hand-picked ones.

This is for the owner's own testing only. It is not a user-facing import feature and nothing in the app's UI or API changes.

## Why a script, and why reuse existing code

The stress test is only meaningful if the data goes through the same code the app uses. If the script had its own TMDB matching or its own scoring prompt, the test would be checking a copy. So the script imports the app's own modules and adds only what is missing: CSV parsing, batching, resuming, and reporting.

## Reuse (do not reimplement)

- `resolveTitleToTmdb(title, releaseYear)` in `lib/tmdb/resolve.ts`: normalized-title matching against TMDB search, with a year filter. Returns `{ id, title, release_year }` or `null`.
- `scoreFilmTone(title, year)` in `lib/watchlist/tone.ts`: the six-axis (-2 to +2) OpenAI scoring call, returning a `FilmTone`. Uses `gpt-5.4-mini`.
- `logCompletionCost` / `estimateCost` in `lib/openai/client.ts`: already called inside `scoreFilmTone`, so per-film cost lines come for free. The script adds a running total on top.
- `WatchlistEntry` and `FilmTone` types from `lib/watchlist/index.ts`.
- `putWatchlistEntry(userId, entry)` in `lib/watchlist/db.ts` for the optional direct-to-DynamoDB output (see Output).

## Input

Letterboxd's data export contains `watchlist.csv` with columns: `Date`, `Name`, `Year`, `Letterboxd URI`. There is no TMDB id, so every film has to be matched by title and year. Parse it properly (quoted titles containing commas are common); do not split on commas by hand.

Take the CSV path as a CLI argument. Do not commit the CSV or any output file; add them to `.gitignore` or keep them under an ignored directory.

## Behaviour

### Pipeline, per film

1. Match: `resolveTitleToTmdb(Name, Year)`.
2. Skip already-done films: if the progress cache (below) already has a result for this Letterboxd URI, reuse it.
3. Score: `scoreFilmTone(match.title, Number(match.release_year))`.
4. Build a `WatchlistEntry` with `filmId` (TMDB id), `title`, `year`, `posterPath`, `addedAt` (from the CSV `Date`, as an ISO string, so the list has realistic spread rather than one timestamp), and `tone`.

### Poster path

`resolveTitleToTmdb` does not return `poster_path`, but `WatchlistEntry` requires `posterPath`. Either extend `TmdbMatch` with an optional `poster_path` (a small, additive change to a shared type; check its other callers first) or have the script call `searchFilms` itself. Prefer the smaller change to shared code, which is to leave `resolve.ts` alone and do the search in the script, unless extending the type turns out to be trivial.

### Retries and the "silent null" problem

`resolveTitleToTmdb` swallows TMDB errors into `null`, so a rate-limit or network blip is indistinguishable from "no such film". The script must not treat a single `null` as a genuine miss:

- Retry a null result a small, fixed number of times with a short backoff before recording the film as unmatched.
- Record unmatched films (with the original name, year and Letterboxd URI) in a separate report, not just a count. Expect a few percent to fail legitimately: foreign-language titles, shorts, and remakes with reused titles.
- Do not "fix" the swallow inside `resolve.ts` as part of this work. That function is shared with the lineage feature, and changing its error behaviour is a separate decision.

### Scoring failures

`scoreFilmTone` throws on failure (the route that calls it treats that as fail-open; the script should not). Retry a small number of times, then record the film in a "scoring failed" list and carry on. A film with no tone is still a useful test case, since the filter treats "no tone" as "matches nothing", but it should be reported so it is not mistaken for a scored film.

### Concurrency and pacing

- Run a small pool (3 to 5 concurrent films). TMDB's limit is far higher than this and is not the constraint; OpenAI rate limits and cost visibility are.
- Log progress as `n / total` with running matched, unmatched, scored and failed counts.

### Resumability

- Write results to a local progress file keyed by Letterboxd URI as each film completes, not at the end. A crash or Ctrl-C at film 600 must not lose the first 599 scores, since each is a paid API call.
- On start, load the progress file and skip anything already present. Provide a flag to ignore it and start fresh.
- Note that `scoreFilmTone` is not cached anywhere else, and the app's own route only scores on first add. The progress file is the only cache in this flow.

### Cost reporting

At the end, print total films scored, total estimated cost, and average cost per film. `estimateCost` returns `null` for a model missing from its pricing table; the total should say how many calls had unknown cost rather than silently counting them as zero.

## Output

Two modes, both producing the same `WatchlistEntry[]`:

1. **JSON file (default).** Write `WatchlistEntry[]` to a JSON file the owner can paste into the browser's `cineflux:watchlist` localStorage key. This needs no sign-in and no AWS table access, and is the simplest way to see the filters against the data.
2. **DynamoDB (optional flag).** Write each entry with `putWatchlistEntry(userId, entry)` to `cineflux-Watchlists` under a `userId` supplied on the command line. Use a clearly fake id (for example `test-letterboxd-import`) so real user data is never touched. The table is one row per `(userId, filmId)`, so there is no per-item size concern at this scale.

Also print a distribution summary of the scored films: for each of the six axes, how many films landed at -2, -1, 0, 1, 2, plus the count at each `confidence` level. This is the part that answers "do the filters hold up": a heavily skewed axis, or a large share of `low` confidence, is a finding about the taxonomy or prompt, not a bug in the script.

## Sign-in interaction (important)

If the generated list is loaded into localStorage in a browser that is signed in, the sign-on sync will merge it into that account's real DynamoDB watchlist (union by filmId, earliest `addedAt` wins, `tone` carried across). That would put hundreds of test films into the owner's real list.

- Document this in the script's help output and in the README section for it.
- Recommend testing in a signed-out browser profile, or a throwaway sign-in, or using the DynamoDB mode with the fake `userId`.
- Before finishing, check what the sync route does with entries that already have a `tone` on the way in (the branch's `mergeEntries` keeps an existing tone, but confirm the sync write path persists it rather than dropping it or re-scoring). Report what you find; do not change the sync behaviour as part of this task.

## Running it

- Most modules the script imports start with `import 'server-only'`, which throws when run outside a Next.js server context. Running with the `react-server` export condition (for example `NODE_OPTIONS=--conditions=react-server`) should make that import a no-op. Verify this works before building on it. If it does not, the fallback is a tiny script-local alias for `server-only` rather than editing the app's modules.
- The `@/` path alias needs to resolve. `tsx` reads it from `tsconfig.json`. `tsx` is not currently a dependency; add it as a dev dependency and add a `yarn` script for the import.
- `lib/ssm.ts` reads the TMDB token and OpenAI key from SSM Parameter Store and has no environment-variable fallback, so the script needs working local AWS credentials for `ap-southeast-2`. Adding a `process.env` fallback in `ssm.ts` is possible but changes shared code; only do it if the credentials route turns out to be impractical, and say so.
- Put the script under `scripts/` (the directory does not exist on this branch yet). Keep it a single file plus, if it helps, one small pure helper for CSV-row-to-entry mapping that can be unit tested.

## Testing

- Unit test the pure parts with Vitest: CSV row parsing (including a quoted title containing a comma), row-to-`WatchlistEntry` mapping (including the `Date` to `addedAt` conversion), and the distribution summary.
- Do not test the TMDB or OpenAI calls against the real APIs in the test suite. Mock the two functions.
- Manual check: run against a CSV of about 10 films first, confirm matches and scores look sensible, confirm the progress file resumes correctly after an interrupted run, then run the full list.

## Out of scope

- No changes to the mood taxonomy, the scoring prompt, `scoreFilmTone`, the filter logic, or the watchlist UI.
- No changes to `resolveTitleToTmdb`'s error handling, `mergeEntries`, or the sync route. Findings about them go in the report, not in code.
- No user-facing "import from Letterboxd" feature, no upload endpoint, no auth changes.
- No score-quality evaluation or golden-pair benchmarking. This script generates data; judging the tagging is a separate exercise.
- Nothing is deployed. The script is run locally and its inputs and outputs are not committed.
