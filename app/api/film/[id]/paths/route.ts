// app/api/film/[id]/paths/route.ts
import { NextResponse } from 'next/server';
import OpenAI from 'openai';

interface CrewMember {
	id: number;
	name: string;
	job: string;
	department: string;
	profile_path: string | null;
}

interface CastMember {
	id: number;
	name: string;
	profile_path: string | null;
	order: number;
}

interface Credits {
	cast: CastMember[];
	crew: CrewMember[];
}

export const dynamic = 'force-static';

export async function GET(
	request: Request,
	{ params }: { params: { id: string } }
) {
	const { id } = params;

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
	const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

	const prompt = `
You are a film guide. Given a starting movie and metadata,
suggest 2-3 interesting "paths" of related films to explore.
Each path should have a short title, and 3-4 films in order.
Explain in 1-2 sentences why the path makes sense.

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

	return NextResponse.json({ movie: movie.title, roadmap: JSON.parse(roadmap) });
}
