import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';
import { estimateCost } from '@/lib/ai-cost';
import { getParameter, SSM_PARAMS } from '@/lib/ssm';
import type { SuggestionGroup, SuggestionFilm, SuggestionDimension } from '../types';

const MODEL = "gpt-5.4-mini";

const FILM_PATHS_INSTRUCTIONS = `
You are a cinephile film curator.
Given a starting film, propose curated film suggestions grouped into 2–4 thematic categories.

Each category must be built around exactly one of these axes. Never use the
same axis twice in one response — pick whichever axes genuinely apply to
this film, and skip the ones that don't:

- plot: shared story mechanics or narrative architecture (heist structure,
  unreliable narrator, slow-burn revenge, mystery-box reveal).
- mood: shared tone and atmosphere — how it feels to watch, not what
  happens (melancholic, claustrophobic, whimsical, dread-soaked).
- character_dynamics: shared relational patterns (mentor/student,
  ensemble-of-strangers, antihero study, found family, folie à deux).
- aesthetic: shared visual or formal technique (long takes, high-contrast
  black and white, practical effects, a distinctive color palette, sound
  design as storytelling). Only use this when the film has a genuinely
  distinctive formal signature — don't force it.
- genre_play: shared genre conventions being honored or subverted (noir
  tropes played straight, horror rules inverted, western iconography
  transplanted elsewhere). Only use this when the film takes a clear
  stance toward its genre.
- movement_or_context: shared cinematic movement, scene, or national
  context (same wave, same era of a national cinema). Use sparingly, and
  describe shared context, not direct influence — direct influence and
  citation belongs in echoes_and_influences below, not here.

plot and mood will apply to nearly any film. Treat aesthetic, genre_play,
and movement_or_context as optional — only reach for them when there's a
real throughline, never invent one to fill a slot.

Most films genuinely support 3–4 distinct categories, not just the 2
minimum — treat 3–4 as the normal outcome and only return fewer when the
material is truly thin for this specific film. Do not stop early just
because plot and mood are already covered; check whether one of the other
axes genuinely applies before settling for a short list.

For each category:
- Give the grouping a short, evocative title (don't just restate the axis name).
- Set "dimension" to the axis it's built on.
- Write 1–2 sentences explaining how this theme relates to the starting film.
- Recommend 4–8 films, each with a brief note (5–12 words) about how it connects.

Do not repeat the starting film's plot. Focus on insight, comparison, and meaningful curation.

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
film. Return at least 2, and aim for 4–5 whenever the film has that much
real critical or fan discussion behind it — don't default to the minimum
when there's more genuine material available.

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
	const apiKey = await getParameter(SSM_PARAMS.OPENAI_API_KEY);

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
		model: MODEL,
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
						minItems: 2,
						maxItems: 4,
						items: {
							type: "object",
							properties: {
								title: { type: "string", minLength: 1, maxLength: 100 },
								dimension: {
									type: "string",
									enum: ["plot", "mood", "character_dynamics", "aesthetic", "genre_play", "movement_or_context"]
								},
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
							required: ["title", "dimension", "films", "explanation"]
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
	const cost = estimateCost(MODEL, aiRes.usage);
	const costLabel = cost === null ? "cost unknown" : `~$${cost.toFixed(5)}`;
	console.info(
		`[film-suggestions] thematic+echoes OpenAI call for "${movie.title}" took ${Date.now() - startedAt}ms, ${costLabel}`
	);

	const roadmap = aiRes.choices[0].message?.function_call?.arguments ?? '';
	const parsed = JSON.parse(roadmap) as {
		paths: Array<{ title: string; dimension: SuggestionDimension; explanation: string; films: SuggestionFilm[] }>;
		echoes_and_influences: SuggestionFilm[];
	};

	const thematicGroups: SuggestionGroup[] = parsed.paths.map((group) => ({
		...group,
		category: 'thematic' as const,
	}));

	const dimensionCounts = new Map<SuggestionDimension, number>();
	for (const group of thematicGroups) {
		if (group.category !== 'thematic') continue;
		dimensionCounts.set(group.dimension, (dimensionCounts.get(group.dimension) ?? 0) + 1);
	}
	for (const [dimension, count] of dimensionCounts) {
		if (count > 1) {
			console.warn(`[film-suggestions] dimension "${dimension}" used ${count}x for "${movie.title}" — model ignored the distinct-axis instruction`);
		}
	}

	const echoesGroup: SuggestionGroup = {
		category: 'echoes',
		title: 'Echoes & influences',
		explanation: `Films that critics and cinephiles have connected to ${movie.title} — some through direct influence, others through noted kinship or discussion, though not all of these are settled film history.`,
		films: parsed.echoes_and_influences,
	};

	// Echoes last — it's the least rigorous section, so position alone
	// communicates that without needing a label.
	return [...thematicGroups, echoesGroup];
}
