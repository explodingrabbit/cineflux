import "server-only";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, tableName } from "@/lib/dynamodb/client";
import {
	FILM_PATHS_CACHE_VERSION,
	FILM_LINEAGE_CACHE_VERSION,
	PERSON_FILMOGRAPHY_CACHE_VERSION,
	type FilmSuggestions,
	type FilmLineage,
	type PersonPoolFilm,
	type FilmCollection,
} from "@/lib/suggestions/types";
import type { FilmTone } from "@/lib/tone";

const TABLE = tableName("FilmPathsCache");
const LINEAGE_TABLE = tableName("FilmLineageCache");
const TONE_TABLE = tableName("FilmToneCache");
const PERSON_FILMOGRAPHY_TABLE = tableName("PersonFilmographyCache");
const COLLECTION_TABLE = tableName("FilmCollectionCache");

// Checked application-side (no DynamoDB TTL config) for every cache of plain
// TMDB data — TMDB's terms cap how long it may be kept.
const TMDB_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// Tone has no browser-side cache to keep in step with, so its version lives
// here. Bump whenever the prompt, JSON schema, or model changes meaningfully.
const FILM_TONE_CACHE_VERSION = 1;

// Bump whenever the stored collection shape changes.
const FILM_COLLECTION_CACHE_VERSION = 1;

export async function getCachedFilmPaths(filmId: string): Promise<FilmSuggestions | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { filmId } }));
		if (!Item || Item.promptVersion !== FILM_PATHS_CACHE_VERSION) return null;
		return Item.roadmap as FilmSuggestions;
	} catch (error) {
		console.warn("getCachedFilmPaths failed, falling back to a cache miss", error);
		return null;
	}
}

export async function putCachedFilmPaths(filmId: string, data: FilmSuggestions): Promise<void> {
	try {
		await ddb.send(new PutCommand({
			TableName: TABLE,
			Item: {
				filmId,
				promptVersion: FILM_PATHS_CACHE_VERSION,
				model: "gpt-5.4-mini",
				generatedAt: new Date().toISOString(),
				roadmap: data,
			},
		}));
	} catch (error) {
		console.warn("putCachedFilmPaths failed, skipping cache write", error);
	}
}

export async function getCachedFilmLineage(filmId: string): Promise<FilmLineage | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({ TableName: LINEAGE_TABLE, Key: { filmId } }));
		if (!Item || Item.promptVersion !== FILM_LINEAGE_CACHE_VERSION) return null;
		return Item.lineage as FilmLineage;
	} catch (error) {
		console.warn("getCachedFilmLineage failed, falling back to a cache miss", error);
		return null;
	}
}

export async function putCachedFilmLineage(filmId: string, data: FilmLineage): Promise<void> {
	try {
		await ddb.send(new PutCommand({
			TableName: LINEAGE_TABLE,
			Item: {
				filmId,
				promptVersion: FILM_LINEAGE_CACHE_VERSION,
				model: "gpt-5.4",
				generatedAt: new Date().toISOString(),
				lineage: data,
			},
		}));
	} catch (error) {
		console.warn("putCachedFilmLineage failed, skipping cache write", error);
	}
}

// Keyed by person + role set (not by film) — the same person's pool is
// reused by every film that credits them, e.g. two films sharing a
// cinematographer. Caches the curated, runtime-filtered pool (not raw TMDB
// credits) in rating order, so a hit costs one DynamoDB read and zero TMDB
// calls, at the price of one cache entry per distinct role set. Nothing
// here depends on the film being viewed.
export async function getCachedPersonFilmography(personId: number, rolesKey: string): Promise<PersonPoolFilm[] | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({
			TableName: PERSON_FILMOGRAPHY_TABLE,
			Key: { personId: String(personId), rolesKey },
		}));
		if (!Item || Item.promptVersion !== PERSON_FILMOGRAPHY_CACHE_VERSION) return null;

		const fetchedAt = typeof Item.fetchedAt === 'string' ? new Date(Item.fetchedAt).getTime() : NaN;
		if (Number.isNaN(fetchedAt) || Date.now() - fetchedAt > TMDB_MAX_AGE_MS) return null;

		return Item.films as PersonPoolFilm[];
	} catch (error) {
		console.warn("getCachedPersonFilmography failed, falling back to a cache miss", error);
		return null;
	}
}

// Writes even an empty/short result — a thin filmography (e.g. a debut
// director) should never be refetched just because it curated down to
// nothing.
export async function putCachedPersonFilmography(personId: number, rolesKey: string, films: PersonPoolFilm[]): Promise<void> {
	try {
		await ddb.send(new PutCommand({
			TableName: PERSON_FILMOGRAPHY_TABLE,
			Item: {
				personId: String(personId),
				rolesKey,
				promptVersion: PERSON_FILMOGRAPHY_CACHE_VERSION,
				fetchedAt: new Date().toISOString(),
				films,
			},
		}));
	} catch (error) {
		console.warn("putCachedPersonFilmography failed, skipping cache write", error);
	}
}

// Keyed by collection, not by film, so every film in a series shares one
// entry. Holds the whole collection, viewed film included.
export async function getCachedFilmCollection(collectionId: number): Promise<FilmCollection | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({
			TableName: COLLECTION_TABLE,
			Key: { collectionId: String(collectionId) },
		}));
		if (!Item || Item.promptVersion !== FILM_COLLECTION_CACHE_VERSION) return null;

		const fetchedAt = typeof Item.fetchedAt === 'string' ? new Date(Item.fetchedAt).getTime() : NaN;
		if (Number.isNaN(fetchedAt) || Date.now() - fetchedAt > TMDB_MAX_AGE_MS) return null;

		return Item.collection as FilmCollection;
	} catch (error) {
		console.warn("getCachedFilmCollection failed, falling back to a cache miss", error);
		return null;
	}
}

export async function putCachedFilmCollection(collectionId: number, collection: FilmCollection): Promise<void> {
	try {
		await ddb.send(new PutCommand({
			TableName: COLLECTION_TABLE,
			Item: {
				collectionId: String(collectionId),
				promptVersion: FILM_COLLECTION_CACHE_VERSION,
				fetchedAt: new Date().toISOString(),
				collection,
			},
		}));
	} catch (error) {
		console.warn("putCachedFilmCollection failed, skipping cache write", error);
	}
}

export async function getCachedFilmTone(filmId: string): Promise<FilmTone | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({ TableName: TONE_TABLE, Key: { filmId } }));
		if (!Item || Item.promptVersion !== FILM_TONE_CACHE_VERSION) return null;
		return Item.tone as FilmTone;
	} catch (error) {
		console.warn("getCachedFilmTone failed, falling back to a cache miss", error);
		return null;
	}
}

export async function putCachedFilmTone(filmId: string, tone: FilmTone): Promise<void> {
	try {
		await ddb.send(new PutCommand({
			TableName: TONE_TABLE,
			Item: {
				filmId,
				promptVersion: FILM_TONE_CACHE_VERSION,
				model: "gpt-5.4-mini",
				generatedAt: new Date().toISOString(),
				tone,
			},
		}));
	} catch (error) {
		console.warn("putCachedFilmTone failed, skipping cache write", error);
	}
}
