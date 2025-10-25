import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';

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

	const prompt = `
You are a film guide for passionate cinephiles.  
Given a starting movie and its metadata, suggest 2–3 interesting "paths" of related films to explore.  

Each path should:  
- Have a short, evocative title.  
- Contain 3–8 films in a deliberate order (chronological, stylistic, or thematic progression).  
- Include the exact title and release year for each film.  
- Explain in 1–2 short sentences why the path makes sense, focusing on cinematic style, historical influence, recurring themes, or cultural impact (not just shared actors, genre, or surface details).  

Prioritize connections that a film buff would find insightful — such as influences, innovations in form, thematic obsessions, critical reception, or how one work inspired or reacted to another.  


Movie: ${movie.title} (${movie.release_date?.slice(0, 4)})
Director: ${connections.director}
Lead Actor: ${connections.leadActor}
Genres: ${connections.genres.join(", ")}
`;

	const aiRes = await client.chat.completions.create({
		model: "gpt-4o-mini",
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

	return result;
}

