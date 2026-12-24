# Cineflux

A Next.js app for exploring films through what connects them, and for keeping a
watchlist you can filter by mood.

- **Film pages** (`/film/[id]`) show TMDB details and where to watch, plus three
  tabs of related films:
  - **by theme**: AI-curated groups (plot, mood, aesthetic, …)
  - **by lineage**: sources, influences and the tradition a film belongs to, AI-curated
  - **by people**: more work from the film's director, writer, cinematographer and
    composer, ranked from TMDB data
- **Watchlist**: add films, mark them watched, and filter by mood (six tone axes
  each film is scored on), genre and streaming provider. It works signed out from
  local storage; signing in with Google syncs it to your account.
- **Landing page** (`/`): a search and popular films for a first visit; your
  watchlist, with filters, search, sort and suggestions, once it has films in it.

## Stack

| | |
|---|---|
| App | Next.js 15 (App Router), React 19, TypeScript, CSS Modules, SWR |
| Film data | [TMDB API](https://developer.themoviedb.org) (typed via `openapi-fetch`) |
| AI | OpenAI (`gpt-5.4-mini` for themes and tone scoring, `gpt-5.4` for lineage) |
| Auth | AWS Cognito with Google sign-in (`react-oidc-context`, `aws-jwt-verify`) |
| Storage | DynamoDB (synced watchlists, server-side caches); localStorage on the client |
| Secrets | AWS SSM Parameter Store |
| Hosting | AWS Amplify Hosting (`amplify.yml`) |
| Tests | Vitest + Testing Library (jsdom) |

## Getting started

Requires Node 22 and Yarn 4 (via Corepack).

```bash
corepack enable
yarn install
git config core.hooksPath hooks   # one-time: enables the pre-push test hook
yarn dev                          # http://localhost:3000
```

### AWS access

The server reads its TMDB and OpenAI keys from SSM Parameter Store and stores data
in DynamoDB, so local development needs AWS credentials for `ap-southeast-2`
(override with `AWS_REGION`) that can access:

- **SSM parameters**: `/cineflux/tmdb-access-token`, `/cineflux/openai-api-key`
- **DynamoDB tables**: `cineflux-Watchlists`, `cineflux-FilmPathsCache`,
  `cineflux-FilmLineageCache`, `cineflux-FilmToneCache`,
  `cineflux-PersonFilmographyCache`, `cineflux-FilmCollectionCache`,
  `cineflux-WatchlistShares` (with its `userId-index`; the role needs
  `GetItem`, `PutItem`, `UpdateItem` and `DeleteItem` on the table, and `Query`
  on `table/cineflux-WatchlistShares/index/*`), `cineflux-Upvotes` (with its
  `voterId-index`; the role needs `GetItem`, `PutItem`, `DeleteItem`, `Query`
  and `BatchWriteItem` on the table, and `Query` on
  `table/cineflux-Upvotes/index/*`)

No `.env` file is needed for those.

## How it fits together

- **AI results are cached** in DynamoDB per film and versioned by the
  `*_CACHE_VERSION` constants in `lib/suggestions/types.ts` and `lib/cache/`.
  Bump a version when its prompt, schema or model changes. Theme, lineage and
  people results are also cached in the browser.
- **The watchlist** lives in localStorage for everyone. When you're signed in,
  every change is also written to DynamoDB, and signing in merges the local and
  account copies. Removed films are kept as tombstones so a stale copy on
  another device can't bring them back (`lib/watchlist/merge.ts`).
- **Tone scores, genres and runtimes** are filled in after a film is added: by the
  watchlist API route when you're signed in, or by a client-side backfill when
  you're not.
- **Watch providers** depend on your region, which is resolved in the browser via
  geolocation (defaulting to AU). They're refreshed in the background once the
  filters have been opened.

## Project layout

```
app/          routes: landing page, /film/[id] tabs, auth callbacks, API routes
components/   UI components, each with its own CSS Module
lib/
  watchlist/    watchlist store, sync, merge rules, mood/genre/provider filters
  suggestions/  theme, lineage and people generators, plus watchlist suggestions
  tone/         mood-axis definitions and OpenAI tone scoring
  tmdb/         TMDB client and fetchers
  cache/        DynamoDB and browser caches
  cognito/      browser auth client and server-side token verification
  hooks/        shared React hooks
scripts/      developer-run data tools
types/        generated TMDB types
plans/        design and implementation plans
```

## Scripts

| Command | |
|---|---|
| `yarn dev` | Dev server |
| `yarn build` / `yarn start` | Production build / serve |
| `yarn test` | Run the test suite once |
| `yarn lint` | ESLint |
| `yarn tsc --noEmit` | Typecheck |
| `yarn types:tmdb` | Regenerate `types/tmdb.v4.d.ts` from TMDB's OpenAPI spec |

The pre-push hook runs `yarn test` before any push that updates `main` and blocks
the push if it fails. Pushes to other branches aren't checked.

### Developer data tools

These are for testing the filters against a large, real watchlist. They aren't
user-facing features.

- **`yarn import:letterboxd <export.csv>`** matches a Letterboxd watchlist or list
  export to TMDB, scores each film's tone and fetches its genres and runtime,
  then writes a `WatchlistEntry[]` JSON file, or writes straight to DynamoDB
  with `--dynamodb --user-id <fake-id>`. Scoring makes one paid OpenAI call per
  film. Progress is saved after every film, so an interrupted run resumes.
- **`yarn apply-metadata <watchlist.json>`** fills in missing genres and runtimes
  on an existing `WatchlistEntry[]` file.
- **`yarn mark-watched:letterboxd <watched.csv> --user-id <cognito-sub>`** marks
  every film in a Letterboxd watched, diary or ratings export as watched on that
  account's watchlist in DynamoDB, dated from the export. Films not on the
  watchlist are skipped. `--dry-run` reports without writing.

All three take `--help` for their options.

> **Careful:** loading either tool's JSON into `cineflux:watchlist` in a browser
> that is, or later becomes, signed in will merge it into that account's real
> watchlist on the next sync. Use a signed-out browser profile, or `--dynamodb`
> with an obviously fake `--user-id`.

## Deployment

Hosted on AWS Amplify Hosting, which runs `yarn install` and `yarn build` as set
out in `amplify.yml`.

## Contributing

See [`AGENTS.md`](AGENTS.md) for project conventions, including how to write
comments.
