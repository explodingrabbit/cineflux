import 'server-only';
import { getFilmDetails } from '@/lib/tmdb/film';
import { getCollectionDetails, type CollectionDetails } from '@/lib/tmdb/collection';
import { getCachedFilmCollection, putCachedFilmCollection } from '@/lib/cache/dynamodb';
import { isReleased } from './tmdb-ranking';
import type { CollectionFilm, FilmCollection, FilmSeries } from './types';

function toFilmCollection(details: CollectionDetails): FilmCollection {
	return {
		name: details.name,
		films: details.parts.map(part => ({
			id: part.id,
			title: part.title ?? '',
			release_date: part.release_date || null,
			poster_path: part.poster_path ?? null,
		})),
	};
}

type ReleasedCollectionFilm = CollectionFilm & { release_date: string };

// Strict `<` so films sharing a date keep TMDB's order.
function byReleaseDate(a: ReleasedCollectionFilm, b: ReleasedCollectionFilm): number {
	if (a.release_date === b.release_date) return 0;
	return a.release_date < b.release_date ? -1 : 1;
}

// Collections list announced and abandoned films too, so only those released
// by `today` count. Null when no other film in the collection does.
export function seriesForFilm(collection: FilmCollection, filmId: number, today = new Date()): FilmSeries | null {
	const todayStr = today.toISOString().slice(0, 10);

	const films = collection.films
		.filter((film): film is ReleasedCollectionFilm => film.id !== filmId && isReleased(film.release_date, todayStr))
		.sort(byReleaseDate)
		.map(film => ({
			id: film.id,
			title: film.title,
			release_year: film.release_date.slice(0, 4),
			poster_path: film.poster_path,
		}));

	if (films.length === 0) return null;
	return { name: collection.name, films };
}

// The other films in the film's TMDB collection, or null when it belongs to
// none.
export async function getFilmSeries(movieId: string): Promise<FilmSeries | null> {
	const startedAt = Date.now();
	const film = await getFilmDetails(movieId);
	const collectionId = film.belongs_to_collection?.id;

	if (!collectionId) {
		console.info(`[film-suggestions] series for ${movieId}: no collection, ${Date.now() - startedAt}ms`);
		return null;
	}

	let collection = await getCachedFilmCollection(collectionId);
	const cacheHit = collection !== null;
	if (!collection) {
		collection = toFilmCollection(await getCollectionDetails(collectionId));
		await putCachedFilmCollection(collectionId, collection);
	}

	const series = seriesForFilm(collection, film.id);

	console.info(
		`[film-suggestions] series for ${movieId}: ${series?.films.length ?? 0} other films in collection ${collectionId} (cache ${cacheHit ? 'hit' : 'miss'}) in ${Date.now() - startedAt}ms`
	);

	return series;
}
