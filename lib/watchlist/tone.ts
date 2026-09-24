import 'server-only';
import { createClient, logCompletionCost } from '@/lib/openai/client';
import type { FilmTone } from './index';

const MODEL = "gpt-5.4-mini";

const TONE_SCORING_PROMPT = `You are scoring a single film on six independent tone axes for a film mood-matching system. Each axis is a spectrum from -2 to +2. Score each axis independently — do not let a film's overall prestige, genre, or "arthouse vs mainstream" status pull multiple axes in the same direction. A grounded, mainstream comedy can still be highly stylised. A heavy, disturbing film can still be ironic and self-aware rather than earnest.

Use the full range. Avoid defaulting to 0 unless the film is genuinely balanced on that specific axis — 0 should be rare, not a safe default. Do not hedge with words like "slightly" or "somewhat" in your reasoning if the score you assign doesn't match that hedge — the reasoning and the number must agree.

AXES

1. ENERGY: slow burn (-2) to fast paced (+2)
   Pacing and rhythm of the film itself, not subject matter.
   Anchors: There Will Be Blood = -2. Mad Max: Fury Road = +2.

2. IMPACT: bleak (-2) to hopeful (+2)
   The emotional note the film leaves the viewer on.
   Anchors: Requiem for a Dream = -2. Paddington 2 = +2.

3. WORLD: grounded (-2) to fantastical (+2)
   Whether the premise/setting includes non-realistic or speculative elements, regardless of visual style or how those elements behave.
   Anchors: Knives Out = -2 (no fantasy elements, despite theatrical staging). Toy Story = +2.

4. STIMULUS: realistic (-2) to stylised (+2)
   Visual and aesthetic register — naturalistic vs heightened, regardless of premise.
   Anchors: The Florida Project = -2. The Grand Budapest Hotel = +2.

5. TONE: earnest (-2) to self-aware (+2)
   Whether the film plays its material straight, or signals awareness of its own conventions through irony, satire, exaggeration, or subversion. This is a property of the storytelling device, not the emotional weight of the experience — do NOT infer this axis from how heavy or light the film's mood feels (that is axis 2, IMPACT). A heavy, disturbing film can still be highly self-aware and satirical. A light, warm film can still be fully earnest, with no ironic distance at all.
   Anchors: Manchester by the Sea = -2 (earnest, no ironic distance, and heavy). Paddington 2 = -2 (earnest and guileless — its warmth is sincere, not ironic — despite being light and comedic). Society / American Psycho = +2 (satirical, self-aware genre play, despite a disturbing, heavy mood). Knives Out = +2 (arch, self-aware genre play, and light).

6. LOGIC: legible (-2) to surreal (+2)
   Whether the film's internal cause-and-effect holds together, or operates by dream-association, symbolism, and ambiguity — via non-linear structure, unreliable reality, or a refusal to explain itself. Independent of pacing (axis 1), fantasy elements (axis 3), and visual style (axis 4): a film can be fantastical and still fully legible (Elf), or grounded and highly surreal (Eraserhead).
   Anchors: Elf = -2 (linear, fully legible, despite a fantastical premise). Mulholland Drive / Eraserhead = +2 (non-causal, dream-logic, actively resists a single legible reading). Memento = +1 (reverse chronology demands active decoding, but is ultimately fully resolvable and causal).

INSTRUCTIONS
- Score the film title given below on all six axes.
- For each axis, briefly justify the score in one sentence before assigning the integer.
- Do not let a high/low score on one axis inform your score on another — check each independently against its own anchors. In particular, TONE (axis 5) and IMPACT (axis 2) must be justified separately: a film's mood being heavy or light is not evidence for its score on TONE.
- If you are not confident about a film's content, say so rather than guessing, and reflect that in the confidence field.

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
					logic: { type: "integer", minimum: -2, maximum: 2 },
					reasoning: {
						type: "object",
						properties: {
							energy: { type: "string" },
							impact: { type: "string" },
							world: { type: "string" },
							stimulus: { type: "string" },
							tone: { type: "string" },
							logic: { type: "string" },
						},
					},
					confidence: { type: "string", enum: ["high", "medium", "low"] },
				},
				required: ["energy", "impact", "world", "stimulus", "tone", "logic", "confidence"],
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

	const { energy, impact, world, stimulus, tone, logic, confidence } = parsed;
	return { energy, impact, world, stimulus, tone, logic, confidence };
}
