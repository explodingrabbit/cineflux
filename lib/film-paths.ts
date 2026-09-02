import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';
import { getCachedFilmPaths, putCachedFilmPaths } from '@/lib/dynamodb/film-paths-cache';

const FILM_PATHS_INSTRUCTIONS = `
You are a cinephile film curator.
Given a starting film, identify its key themes, moods, formal qualities, and narrative patterns.
Then propose curated film suggestions grouped into 3–6 thematic categories.

For each category:

Give the grouping a short, evocative title.

Write 1–2 sentences explaining how this theme relates to the starting film.

Recommend 4–8 films, each with a brief note (5–12 words) about how it connects.

The categories should be distinct (e.g., psychodrama, environmental dread, outsider vs. locals, masculinity under pressure, surreal breakdowns).

At the end, provide an optional section:
“Closest Matches” — 3–5 films that most directly align with the starting film.

Do not repeat the starting film’s plot. Focus on insight, comparison, and meaningful curation.
`;

function buildFilmPathsPrompt({
	title,
	releaseYear,
	director,
	leadActor,
	genres,
}: {
	title: string;
	releaseYear: string | undefined;
	director: string | null;
	leadActor: string | null;
	genres: string[];
}): string {
	return `${FILM_PATHS_INSTRUCTIONS}

Movie: ${title} (${releaseYear})
Director: ${director}
Lead Actor: ${leadActor}
Genres: ${genres.join(", ")}
`;
}

export type FilmPath = {
	title: string;
	films: Array<{
		title: string;
		release_year: string;
		reason: string;
		id?: number;
		poster_path?: string | null;
		backdrop_path?: string | null;
	}>;
	explanation: string;
}

export type FilmPaths = {
	movie: string;
	roadmap: {
		paths: FilmPath[];
	};
}

// Re-export types for convenience
export type { FilmDetails, Credits, CrewMember, CastMember } from '@/lib/tmdb/film';

export async function generateFilmPaths(movieId: string): Promise<FilmPaths> {
	const cached = await getCachedFilmPaths(movieId);
	if (cached) return cached;

	// --- Step 1. Fetch movie details and credits directly from TMDB ---
	const { film: movie, credits } = await getFilmData(movieId);

	// --- Step 2. Build raw connections ---
	const director = credits.crew.find(
		(c: CrewMember) => c.job === 'Director'
	);
	const leadActor = credits.cast[0];

	const connections = {
		director: director?.name || null,
		leadActor: leadActor?.name || null,
		genres: movie.genres.map((g: { name: string }) => g.name),
	};

	// --- Step 2. Ask AI to create roadmap ---
	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');
	
	const client = new OpenAI({ apiKey });

	const prompt = buildFilmPathsPrompt({
		title: movie.title,
		releaseYear: movie.release_date?.slice(0, 4),
		director: connections.director,
		leadActor: connections.leadActor,
		genres: connections.genres,
	});

	const aiRes = await client.chat.completions.create({
		model: "gpt-5.1",
		messages: [
			{ role: "system", content: "You generate JSON film roadmaps only." },
			{ role: "user", content: prompt }
		],
		temperature: 0.7,
		functions: [{
			name: "generate_film_paths",
			description: "Generate film exploration paths",
			parameters: {
				type: "object",
				properties: {
					paths: {
						type: "array",
						minItems: 2,
						maxItems: 3,
						items: {
							type: "object",
							properties: {
								title: { type: "string", minLength: 1, maxLength: 100 },
								films: {
									type: "array",
									minItems: 3,
									maxItems: 8,
									items: {
										type: "object",
										properties: {
											title: { type: "string", minLength: 1 },
											release_year: { type: "string", pattern: "^\\d{4}$" },
											reason: { type: "string", minLength: 10, maxLength: 200 }
										},
										required: ["title", "release_year", "reason"]
									}
								},
								explanation: { type: "string", minLength: 20, maxLength: 300 }
							},
							required: ["title", "films", "explanation"]
						}
					}
				},
				required: ["paths"]
			}
		}],
		function_call: { name: "generate_film_paths" }
	});

	const roadmap = aiRes.choices[0].message?.function_call?.arguments ?? '';
	const parsedRoadmap = JSON.parse(roadmap);

	// Prepare the response
	const result: FilmPaths = {
		movie: movie.title,
		roadmap: {
			...parsedRoadmap,
		}
	};

	await putCachedFilmPaths(movieId, result);
	return result;
}

