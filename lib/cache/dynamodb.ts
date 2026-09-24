import "server-only";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, tableName } from "@/lib/dynamodb/client";
import { FILM_PATHS_CACHE_VERSION, FILM_LINEAGE_CACHE_VERSION, type FilmSuggestions, type FilmLineage } from "@/lib/suggestions/types";

const TABLE = tableName("FilmPathsCache");
const LINEAGE_TABLE = tableName("FilmLineageCache");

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
