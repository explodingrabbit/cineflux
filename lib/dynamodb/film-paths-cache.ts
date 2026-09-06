import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { ddb, tableName } from "./client";
import type { FilmSuggestions } from "@/lib/suggestions/suggestion-types";

const TABLE = tableName("FilmPathsCache");
const PROMPT_VERSION = 2; // bump whenever the prompt, schema, or model changes — 2: response shape changed (roadmap.paths -> groups) and canonical connections were added

export async function getCachedFilmPaths(filmId: string): Promise<FilmSuggestions | null> {
	try {
		const { Item } = await ddb.send(new GetCommand({ TableName: TABLE, Key: { filmId } }));
		if (!Item || Item.promptVersion !== PROMPT_VERSION) return null;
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
				promptVersion: PROMPT_VERSION,
				model: "gpt-5.1",
				generatedAt: new Date().toISOString(),
				roadmap: data,
			},
		}));
	} catch (error) {
		console.warn("putCachedFilmPaths failed, skipping cache write", error);
	}
}
