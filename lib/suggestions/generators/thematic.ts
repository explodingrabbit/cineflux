import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';
import type { SuggestionGroup, SuggestionFilm } from '../types';

const FILM_PATHS_INSTRUCTIONS = `
You are a cinephile film curator.
Given a starting film, identify its key themes, moods, formal qualities, and narrative patterns.
Then propose curated film suggestions grouped into 1–3 thematic categories.

For each category:

Give the grouping a short, evocative title.

Write 1–2 sentences explaining how this theme relates to the starting film.

Recommend 4–8 films, each with a brief note (5–12 words) about how it connects.

The categories should be distinct (e.g., psychodrama, environmental dread, outsider vs. locals, masculinity under pressure, surreal breakdowns).

At the end, provide an optional section:
“Closest Matches” — 3–5 films that most directly align with the starting film.

Do not repeat the starting film’s plot. Focus on insight, comparison, and meaningful curation.

Separately from the thematic categories above, also identify films that
critics, cinephiles, or film discussion more broadly have connected to the
starting film — whether through:
(a) direct citation, acknowledged influence, or remake
(b) a shared structural device, premise, or narrative architecture
(c) a stylistic or narrative kinship that's been noted or drawn by some
    critics or commentators, even if it isn't universal consensus

Favor connections that reflect a real, existing thread of critical or fan
discussion over ones you are constructing purely from your own analysis — but
if you're not certain such discussion exists, it's fine to include your best
judgment of what that discussion would likely be, rather than omitting the
film. Return at least 2.

For each, note the connection in hedged, attributive language ("often
mentioned alongside," "some critics have drawn a line between," "frequently
cited as an influence on") rather than presenting it as settled fact.

Place these in "echoes_and_influences" — keep this list entirely separate
from the thematic "paths" above; a film can appear in both if genuinely
relevant to each.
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

export async function generateThematicAndEchoesGroups(
	movie: Awaited<ReturnType<typeof getFilmData>>['film'],
	credits: Awaited<ReturnType<typeof getFilmData>>['credits']
): Promise<SuggestionGroup[]> {
	// --- Step 1. Build raw connections ---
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

	const startedAt = Date.now();
	const aiRes = await client.chat.completions.create({
		model: "gpt-5.1",
		messages: [
			{ role: "system", content: "You generate JSON film roadmaps only." },
			{ role: "user", content: prompt }
		],
		temperature: 0.7,
		functions: [{
			name: "generate_film_suggestions",
			description: "Generate thematic film suggestion groups and loosely-related historical connections",
			parameters: {
				type: "object",
				properties: {
					paths: {
						type: "array",
						minItems: 1,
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
					},
					echoes_and_influences: {
						type: "array",
						minItems: 2,
						maxItems: 5,
						items: {
							type: "object",
							properties: {
								title: { type: "string", minLength: 1 },
								release_year: { type: "string", pattern: "^\\d{4}$" },
								basis: {
									type: "string",
									enum: ["citation_or_influence", "remake_or_structural_twin", "noted_kinship"]
								},
								reason: { type: "string", minLength: 15, maxLength: 180 }
							},
							required: ["title", "release_year", "basis", "reason"]
						}
					}
				},
				required: ["paths", "echoes_and_influences"]
			}
		}],
		function_call: { name: "generate_film_suggestions" }
	});
	console.info(`[film-suggestions] thematic+echoes OpenAI call for "${movie.title}" took ${Date.now() - startedAt}ms`);

	const roadmap = aiRes.choices[0].message?.function_call?.arguments ?? '';
	const parsed = JSON.parse(roadmap) as {
		paths: Array<Omit<SuggestionGroup, 'category'> & { films: SuggestionFilm[] }>;
		echoes_and_influences: SuggestionFilm[];
	};

	const thematicGroups: SuggestionGroup[] = parsed.paths.map((group) => ({
		...group,
		category: 'thematic' as const,
	}));

	const echoesGroup: SuggestionGroup = {
		category: 'echoes',
		title: 'Echoes & Influences',
		explanation: `Films that critics and cinephiles have connected to ${movie.title} — some through direct influence, others through noted kinship or discussion, though not all of these are settled film history.`,
		films: parsed.echoes_and_influences,
	};

	// Echoes last — it's the least rigorous section, so position alone
	// communicates that without needing a label.
	return [...thematicGroups, echoesGroup];
}
