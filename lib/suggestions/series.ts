import 'server-only';
import { getFilmDetails } from '@/lib/tmdb/film';
import { getCollectionDetails, type CollectionDetails } from '@/lib/tmdb/collection';
import { getCachedFilmCollection, putCachedFilmCollection } from '@/lib/cache/dynamodb';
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

// Strict `<` so films sharing a date keep TMDB's order.
function byReleaseDate(a: CollectionFilm, b: CollectionFilm): number {
	if (a.release_date === b.release_date) return 0;
	if (a.release_date === null) return 1;
	if (b.release_date === null) return -1;
	return a.release_date < b.release_date ? -1 : 1;
}

// Null when the collection holds no film besides the one being viewed.
export function seriesForFilm(collection: FilmCollection, filmId: number): FilmSeries | null {
	const films = collection.films
		.filter(film => film.id !== filmId)
		.sort(byReleaseDate)
		.map(film => ({
			id: film.id,
			title: film.title,
			release_year: film.release_date?.slice(0, 4) ?? '',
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
