import { NextResponse, type NextRequest } from 'next/server';
import { getUserSub } from '@/lib/cognito/server';
import { getWatchlistEntry, putWatchlistEntry, deleteWatchlistEntry } from '@/lib/watchlist/db';
import { generateFilmTone } from '@/lib/tone/score';
import { getFilmDetails } from '@/lib/tmdb/film';
import type { FilmTone } from '@/lib/watchlist';

export const PUT = async (req: NextRequest, { params }: RouteContext<'/api/watchlist/[filmId]'>) => {
	const sub = await getUserSub(req);
	if (!sub) {
		return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
	}

	const { filmId: filmIdParam } = await params;
	const filmId = Number(filmIdParam);
	if (!Number.isFinite(filmId)) {
		return NextResponse.json({ status: 'error', error: 'Invalid filmId' }, { status: 400 });
	}

	try {
		const body = await req.json();
		if (typeof body?.title !== 'string' || typeof body?.addedAt !== 'string') {
			return NextResponse.json({ status: 'error', error: 'Missing title or addedAt' }, { status: 400 });
		}

		const existing = await getWatchlistEntry(sub, filmId);

		// Score only on a genuine new add or a row that predates this feature
		// (no tone yet) — never on a re-PUT of an already-scored entry, e.g. a
		// watched/unwatched toggle re-sending the full entry. Fails open: an
		// OpenAI error must not block the watchlist write, same convention as
		// the fail-open comments in lib/watchlist/sync.ts. Goes through the
		// shared cache (generateFilmTone) rather than scoring directly, so a
		// film already viewed on its own page — or added by anyone else — is a
		// cache hit here instead of a fresh OpenAI call.
		let tone: FilmTone | undefined = existing?.tone;
		if (!tone) {
			try {
				tone = await generateFilmTone(String(filmId));
			} catch (error) {
				console.error(`[watchlist] tone scoring failed for filmId=${filmId}:`, error);
			}
		}

		// Same backfill convention as tone above, and the same fail-open
		// requirement: a TMDB error must not block the watchlist write. `[]`
		// (a film with genuinely no genres) counts as already resolved, so
		// this only ever fetches once per row. Runtime rides along on the same
		// TMDB call rather than triggering a second fetch.
		let genres: string[] | undefined = existing?.genres;
		let runtime: number | undefined = existing?.runtime;
		if (!genres || runtime === undefined) {
			try {
				const details = await getFilmDetails(String(filmId));
				genres ??= details.genres.map(genre => genre.name);
				runtime ??= details.runtime;
			} catch (error) {
				console.error(`[watchlist] genre/runtime backfill failed for filmId=${filmId}:`, error);
			}
		}

		// Only filmId/title/year/posterPath/addedAt/watchedAt are validated and
		// normalized here — anything else on the body (e.g. a field a newer
		// client attaches) rides through via `...rest` instead of being
		// silently dropped. putWatchlistEntry only ever SETs/REMOVEs the fields
		// present on this entry, so omitting watchedAt here (e.g. when
		// un-watching) still correctly clears it, without touching any other
		// attribute already on the row.
		const { filmId: _filmId, title, year, posterPath, addedAt, watchedAt, ...rest } = body;

		await putWatchlistEntry(sub, {
			...rest,
			filmId,
			title,
			year: typeof year === 'number' ? year : null,
			posterPath: typeof posterPath === 'string' ? posterPath : null,
			addedAt,
			...(typeof watchedAt === 'string' ? { watchedAt } : {}),
			...(tone ? { tone } : {}),
			...(genres ? { genres } : {}),
			...(typeof runtime === 'number' ? { runtime } : {}),
		});

		return NextResponse.json(
			{ status: 'ok', ...(tone ? { tone } : {}), ...(genres ? { genres } : {}), ...(typeof runtime === 'number' ? { runtime } : {}) },
			{ status: 200 }
		);
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};

export const DELETE = async (req: NextRequest, { params }: RouteContext<'/api/watchlist/[filmId]'>) => {
	const sub = await getUserSub(req);
	if (!sub) {
		return NextResponse.json({ status: 'error', error: 'Unauthorized' }, { status: 401 });
	}

	const { filmId: filmIdParam } = await params;
	const filmId = Number(filmIdParam);
	if (!Number.isFinite(filmId)) {
		return NextResponse.json({ status: 'error', error: 'Invalid filmId' }, { status: 400 });
	}

	try {
		await deleteWatchlistEntry(sub, filmId);

		return NextResponse.json({ status: 'ok' }, { status: 200 });
	} catch (error) {
		return NextResponse.json(
			{ status: 'error', error: error instanceof Error ? error.message : String(error) },
			{ status: 500 }
		);
	}
};
