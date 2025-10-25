// app/api/film/[id]/paths/route.ts
import { NextResponse } from 'next/server';
import OpenAI from 'openai';

// Types for this API route
export type CrewMember = {
	id: number;
	name: string;
	job: string;
	department: string;
	profile_path: string | null;
}

export type CastMember = {
	id: number;
	name: string;
	character: string;
	profile_path: string | null;
	order: number;
}

export type Credits = {
	cast: CastMember[];
	crew: CrewMember[];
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

export const dynamic = 'force-static';

export async function GET(
	request: Request,
	{ params }: RouteContext<'/api/film/[id]/paths'>
) {
	const { id } = await params;

	// --- Step 1. Fetch movie details and credits using internal API routes ---
	const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
	const [movieRes, creditsRes] = await Promise.all([
		fetch(`${baseUrl}/api/film/${id}`),
		fetch(`${baseUrl}/api/film/${id}/credits`)
	]);

	if (!movieRes.ok) {
		return NextResponse.json({ error: 'Failed to fetch movie details' }, { status: movieRes.status });
	}

	if (!creditsRes.ok) {
		return NextResponse.json({ error: 'Failed to fetch movie credits' }, { status: creditsRes.status });
	}

	const movie = await movieRes.json();
	const credits: Credits = await creditsRes.json();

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

	// --- Step 3. Ask AI to create roadmap ---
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
		response_format: { type: "json_object" } // forces valid JSON
	});

	const roadmap = aiRes.choices[0].message?.content ?? '';
	const parsedRoadmap = JSON.parse(roadmap);

	// --- Step 4. Search for film details to get IDs and poster paths ---
	/* const enhancedPaths = await Promise.all(
		parsedRoadmap.paths.map(async (path: FilmPath) => {
			const enhancedFilms = await Promise.all(
				path.films.map(async (film: { title: string; release_year: string; reason: string }) => {
					try {
						// Search for the film using internal API route with year parameter
						const searchResponse = await fetch(
							`${baseUrl}/api/film/search?q=${encodeURIComponent(film.title)}&year=${film.release_year}`
						);
						
						if (searchResponse.ok) {
							const searchData = await searchResponse.json();
							const foundFilm = searchData.results?.[0]; // First result should be the best match
							
							if (foundFilm) {
								return {
									...film,
									id: foundFilm.id,
									poster_path: foundFilm.poster_path,
									backdrop_path: foundFilm.backdrop_path
								};
							}
						}
					} catch (error) {
						console.error(`Error searching for film ${film.title}:`, error);
					}
					
					// Return original film data if search fails
					return film;
				})
			);
			
			return {
				...path,
				films: enhancedFilms
			};
		})
	); */

	return NextResponse.json({ 
		movie: movie.title, 
		roadmap: { 
			...parsedRoadmap, 
			//paths: enhancedPaths 
		} 
	});
}
