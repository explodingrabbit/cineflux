This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Development setup

This repo uses a local git hook to run tests before any push to `main`.
One-time setup after cloning:

    git config core.hooksPath hooks

Feature branches push normally with no extra checks; pushing to `main`
runs `yarn test` first and blocks the push if it fails.

## Scripts

### Letterboxd watchlist import (mood filter stress test)

`scripts/import-letterboxd-watchlist.ts` is a developer-run tool for
stress-testing the mood filters against a large, realistic watchlist instead
of a handful of hand-picked films. It takes a Letterboxd `watchlist.csv`
export, matches each film to TMDB, scores it on the app's own mood axes
(reusing the same matching/scoring code the app itself uses), and writes out
a `WatchlistEntry[]`. It is a local dev tool only — no user-facing import
feature, no app UI or API changes.

```bash
yarn import:letterboxd path/to/watchlist.csv
yarn import:letterboxd --help   # full option list
```

Needs local AWS credentials for `ap-southeast-2` (TMDB/OpenAI keys are read
from SSM Parameter Store, same as the running app) and an OpenAI-billed key —
scoring makes one paid API call per film. It resumes automatically if
interrupted (progress is saved after every film), and can write its output
either to a JSON file (default) or straight to DynamoDB under a fake test
`userId` via `--dynamodb --user-id <fake-id>`.

**Important:** loading the JSON output into `cineflux:watchlist` in a
browser that is (or later becomes) signed in will merge it into that
account's *real* DynamoDB watchlist on the next sign-in sync. Use a
signed-out browser profile or a throwaway sign-in for the JSON output, or
use `--dynamodb` with an obviously fake `--user-id` instead.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
