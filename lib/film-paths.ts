import OpenAI from 'openai';
import { getMovieData, type CrewMember } from '@/lib/tmdb/movie';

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
export type { FilmDetails as Movie, Credits, CrewMember, CastMember } from '@/lib/tmdb/movie';

// In-memory cache for film paths
const pathCache = new Map<string, { data: FilmPaths; timestamp: number }>();
const CACHE_TTL = 60 * 60 * 1000; // 1 hour in milliseconds

export async function generateFilmPaths(
	movieId: string,
	options?: {
		useCache?: boolean;
		openaiApiKey?: string;
	}
): Promise<FilmPaths> {
	const { useCache = true, openaiApiKey } = options || {};

	// Check cache first if enabled
	if (useCache) {
		const cacheKey = `film-paths-${movieId}`;
		const cached = pathCache.get(cacheKey);

		if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
			console.log(`Cache hit for film ${movieId}`);
			return cached.data;
		}

		console.log(`Cache miss for film ${movieId}, generating new paths...`);
	}

	// --- Step 1. Fetch movie details and credits directly from TMDB ---
	const { movie, credits } = await getMovieData(movieId);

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
	const apiKey = openaiApiKey || process.env.OPENAI_API_KEY;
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
		response_format: { type: "json_object" } // forces valid JSON
	});

	const roadmap = aiRes.choices[0].message?.content ?? '';
	const parsedRoadmap = JSON.parse(roadmap);

	// Prepare the response
	const result: FilmPaths = { 
		movie: movie.title, 
		roadmap: { 
			...parsedRoadmap, 
		} 
	};

	// Cache the result if caching is enabled
	if (useCache) {
		const cacheKey = `film-paths-${movieId}`;
		pathCache.set(cacheKey, { data: result, timestamp: Date.now() });
	}

	return result;
}

// Helper function to clear cache (useful for testing or manual cache invalidation)
export function clearFilmPathsCache(movieId?: string): void {
	if (movieId) {
		pathCache.delete(`film-paths-${movieId}`);
	} else {
		pathCache.clear();
	}
}

// Helper function to get cache stats
export function getCacheStats(): { size: number; keys: string[] } {
	return {
		size: pathCache.size,
		keys: Array.from(pathCache.keys())
	};
}
