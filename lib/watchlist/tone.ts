import 'server-only';
import { createClient, logCompletionCost } from '@/lib/openai/client';
import type { FilmTone } from './index';

const MODEL = "gpt-5.4-mini";

const TONE_SCORING_PROMPT = `You are scoring a single film on six independent tone axes for a film mood-matching system. Each axis is a spectrum from -2 to +2. Score each axis independently — do not let a film's overall prestige, genre, or "arthouse vs mainstream" status pull multiple axes in the same direction. A grounded, mainstream comedy can still be highly stylised. A serious, unconventional film can still be visually realistic.

Use the full range. Avoid defaulting to 0 unless the film is genuinely balanced on that specific axis — 0 should be rare, not a safe default.

AXES

1. ENERGY: slow burn (-2) to fast paced (+2)
   Pacing and rhythm of the film itself, not subject matter.
   Anchors: There Will Be Blood = -2. Mad Max: Fury Road = +2.

2. IMPACT: bleak (-2) to hopeful (+2)
   The emotional note the film leaves the viewer on.
   Anchors: Requiem for a Dream = -2. Paddington 2 = +2.

3. WORLD: grounded (-2) to fantastical (+2)
   Whether the premise/setting includes non-realistic or speculative elements, regardless of visual style.
   Anchors: Knives Out = -2 (no fantasy elements, despite theatrical staging). Toy Story = +2.

4. STIMULUS: realistic (-2) to stylised (+2)
   Visual and aesthetic register — naturalistic vs heightened, regardless of premise.
   Anchors: The Florida Project = -2. The Grand Budapest Hotel = +2.

5. TONE: serious (-2) to ironic (+2)
   Emotional register and sincerity, not overall mood.
   Anchors: Manchester by the Sea = -2. Knives Out = +2.

6. STRUCTURE: conventional (-2) to unconventional (+2)
   Narrative structure and storytelling convention, independent of visual style.
   Anchors: Elf = -2 (straightforward structure despite a fantastical premise). Boyhood = +2 (unconventional structure despite grounded, realistic visual style).

INSTRUCTIONS
- Score the film title given below on all six axes.
- For each axis, briefly justify the score in one sentence before assigning the integer, so you don't default to an easy answer.
- Do not let a high/low score on one axis inform your score on another — check each independently against its own anchors.
- If you are not confident about a film's content, say so rather than guessing.

Return the result via the score_film_tone function.

FILM: {{title}} ({{year}})
`;

function buildTonePrompt(title: string, year: number | null): string {
	return TONE_SCORING_PROMPT
		.replace('{{title}}', title)
		.replace('{{year}}', year ? String(year) : 'year unknown');
}

// Not fail-open itself — the caller (the watchlist PUT route) decides what
// fail-open means for the watchlist write; this just does the OpenAI call
// and either returns a score or throws.
export async function scoreFilmTone(title: string, year: number | null): Promise<FilmTone> {
	const client = await createClient();

	const startedAt = Date.now();
	const aiRes = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: "You score films on tone axes and return structured JSON only." },
			{ role: "user", content: buildTonePrompt(title, year) },
		],
		functions: [{
			name: "score_film_tone",
			description: "Score a film on six independent tone axes",
			parameters: {
				type: "object",
				properties: {
					energy: { type: "integer", minimum: -2, maximum: 2 },
					impact: { type: "integer", minimum: -2, maximum: 2 },
					world: { type: "integer", minimum: -2, maximum: 2 },
					stimulus: { type: "integer", minimum: -2, maximum: 2 },
					tone: { type: "integer", minimum: -2, maximum: 2 },
					structure: { type: "integer", minimum: -2, maximum: 2 },
					reasoning: {
						type: "object",
						properties: {
							energy: { type: "string" },
							impact: { type: "string" },
							world: { type: "string" },
							stimulus: { type: "string" },
							tone: { type: "string" },
							structure: { type: "string" },
						},
					},
					confidence: { type: "string", enum: ["high", "medium", "low"] },
				},
				required: ["energy", "impact", "world", "stimulus", "tone", "structure", "confidence"],
			},
		}],
		function_call: { name: "score_film_tone" },
	});

	logCompletionCost(`[watchlist-tone] scored "${title}" in`, MODEL, aiRes.usage, startedAt);

	const raw = aiRes.choices[0].message?.function_call?.arguments ?? '';
	const parsed = JSON.parse(raw) as FilmTone & { reasoning?: Record<string, string> };

	// Logged in full (including reasoning) even though only the six axes +
	// confidence get persisted below — reasoning improves the model's own
	// scoring per the prompt's own rationale, but isn't kept in storage, so
	// this is the only place it's visible after the fact.
	console.info(`[watchlist-tone] full response for "${title}":`, parsed);

	const { energy, impact, world, stimulus, tone, structure, confidence } = parsed;
	return { energy, impact, world, stimulus, tone, structure, confidence };
}
