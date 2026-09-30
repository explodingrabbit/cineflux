import "server-only";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, tableName } from "@/lib/dynamodb/client";
import { FILM_PATHS_CACHE_VERSION, FILM_LINEAGE_CACHE_VERSION, type FilmSuggestions, type FilmLineage } from "@/lib/suggestions/types";
import type { FilmTone } from "@/lib/watchlist";

const TABLE = tableName("FilmPathsCache");
const LINEAGE_TABLE = tableName("FilmLineageCache");
const TONE_TABLE = tableName("FilmToneCache");

// Not shared with a localStorage mirror the way FILM_PATHS_CACHE_VERSION/
// FILM_LINEAGE_CACHE_VERSION are (see lib/suggestions/types.ts) — tone has no
// browser-side cache, so this can live locally rather than in a cross-file
// shared constant. Bump whenever the prompt, JSON schema, or model changes
// meaningfully.
const FILM_TONE_CACHE_VERSION = 1;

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
