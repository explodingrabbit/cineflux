import 'server-only';
import { createClient, logCompletionCost } from '@/lib/openai/client';
import { getFilmDetails } from '@/lib/tmdb/film';
import { getCachedFilmTone, putCachedFilmTone } from '@/lib/cache/dynamodb';
import type { FilmTone } from './index';

const MODEL = "gpt-5.4-mini";

const TONE_SCORING_PROMPT = `You are scoring a single film on six independent tone axes for a film mood-matching system. Each axis is a spectrum from -2 to +2. Score each axis independently — do not let a film's overall prestige, genre, or "arthouse vs mainstream" status pull multiple axes in the same direction. A grounded, mainstream comedy can still be highly stylised. A heavy, disturbing film can still be ironic and self-aware rather than earnest.

Use the full range. Avoid defaulting to 0 unless the film is genuinely balanced on that specific axis — 0 should be rare, not a safe default. Do not hedge with words like "slightly" or "somewhat" in your reasoning if the score you assign doesn't match that hedge — the reasoning and the number must agree.

AXES

1. ENERGY: slow burn (-2) to fast paced (+2)
   How fast the film moves: the pace at which the story advances and the rhythm of its scenes and editing (scene length, cutting rate, momentum). Judge the film's own rhythm, not its subject matter: volatile or manic characters, violence, drug use, danger and emotional intensity do NOT make a film fast paced, and a slow, deliberate film about violent events is still slow. A calm, dialogue-led film can still move quickly if scenes are short and the story keeps advancing.
   Anchors: There Will Be Blood = -2. Taxi Driver = -1 (violent, volatile subject matter, but a slow, deliberate rhythm). Before Sunrise = -1 (unhurried, dialogue-led). The Social Network = +1 (dense, quick dialogue and cutting, but not action-driven). Mad Max: Fury Road = +2.

2. IMPACT: bleak (-2) to hopeful (+2)
   The emotional note the film leaves the viewer on.
   Anchors: Requiem for a Dream = -2. Paddington 2 = +2.

3. WORLD: grounded (-2) to fantastical (+2)
   Whether the premise includes non-realistic or speculative elements (supernatural, paranormal, science-fiction, monsters, magic), regardless of visual style or how those elements behave. Judge the premise, not how ordinary the setting looks: a ghost, a possession, a vampire, a telekinetic or an impossible machine in an otherwise realistic, present-day setting still moves this axis clearly above grounded. Score -2 only when nothing in the premise departs from ordinary reality.
   Anchors: Knives Out = -2 (no fantasy elements, despite theatrical staging). The Sixth Sense / Ex Machina / Toy Story = +1 (ordinary, realistic settings, but a supernatural or speculative element drives the premise). Spirited Away / The Lord of the Rings = +2 (an entirely invented world with its own rules).

4. STIMULUS: realistic (-2) to stylised (+2)
   How the film is photographed and designed — cinematography, production design, colour, lighting, editing and sound — from naturalistic to heightened. Judge only what the film looks and sounds like, not its subject matter or how it is performed: a broad comedy, a surreal story or a violent thriller can be shot plainly, and a film about ordinary life can be strikingly composed. Performance style, humour, and how strange the events are do NOT count here (see axes 3, 5 and 6). Most conventionally shot films sit around -1; reserve +1 for a visual design a viewer would notice as a deliberate choice, and +2 for a film whose look is its defining feature. A documentary can score above 0 if its footage is deliberately composed rather than simply captured.
   Anchors: The Florida Project = -2. Groundhog Day = -1 (outlandish premise, plain conventional photography). Drive = +1 (neon-lit and deliberately composed, but a grounded world). The Grand Budapest Hotel = +2.

5. TONE: earnest (-2) to self-aware (+2)
   Whether the film plays its material straight, or signals awareness of its own conventions through irony, satire, exaggeration, or subversion. This is a property of the storytelling device, not the emotional weight of the experience — do NOT infer this axis from how heavy or light the film's mood feels (that is axis 2, IMPACT). A heavy, disturbing film can still be highly self-aware and satirical. A light, warm film can still be fully earnest, with no ironic distance at all.
   Anchors: Manchester by the Sea = -2 (earnest, no ironic distance, and heavy). Paddington 2 = -2 (earnest and guileless — its warmth is sincere, not ironic — despite being light and comedic). Society / American Psycho = +2 (satirical, self-aware genre play, despite a disturbing, heavy mood). Knives Out = +2 (arch, self-aware genre play, and light).

6. LOGIC: legible (-2) to surreal (+2)
   Whether the film's internal cause-and-effect holds together, or operates by dream-association, symbolism, and ambiguity — via unreliable reality, events that are never explained, or a refusal to resolve into a single coherent account. Independent of pacing (axis 1), fantasy elements (axis 3), visual style (axis 4), and chronology: a film can be fantastical and still fully legible (Elf), or grounded and highly surreal (Eraserhead). Non-linear structure alone (flashbacks, out-of-order timelines, multiple viewpoints on the same events) does NOT make a film surreal — if the events add up to a clear causal account once you have seen it all, score it as legible. Likewise, poetic, impressionistic or elliptical storytelling is not surreal if the events themselves remain plainly causal, and a film's oddness, dark humour or genre strangeness is not evidence for this axis.
   Anchors: Elf = -2 (linear, fully legible, despite a fantastical premise). Pulp Fiction = -1 (out-of-order chapters, but every event is causal and resolves clearly). Caché = +1 (the central mystery is never explained, but the events around it still hold together). Mulholland Drive / Eraserhead = +2 (non-causal, dream-logic, actively resists a single legible reading).

INSTRUCTIONS
- Score the film title given below on all six axes.
- For each axis, briefly justify the score in one sentence before assigning the integer.
- Do not let a high/low score on one axis inform your score on another — check each independently against its own anchors. In particular, TONE (axis 5) and IMPACT (axis 2) must be justified separately: a film's mood being heavy or light is not evidence for its score on TONE.
- If you are not confident about a film's content, say so rather than guessing, and reflect that in the confidence field.

Return the result via the score_film_tone function.

FILM: {{title}} ({{year}})`;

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

// Cache-through wrapper, same shape as generateFilmSuggestions/
// generateFilmLineage (lib/suggestions/index.ts) — the one entry point every
// caller (the public film-page route, the authenticated watchlist PUT route,
// and the signed-out add-time top-up) goes through, so a given film's tone is
// computed by OpenAI at most once ever, whichever caller hits it first.
export async function generateFilmTone(filmId: string): Promise<FilmTone> {
	const cached = await getCachedFilmTone(filmId);
	if (cached) return cached;

	const film = await getFilmDetails(filmId);
	const year = film.release_date ? new Date(film.release_date).getFullYear() : null;
	const tone = await scoreFilmTone(film.title, year);

	await putCachedFilmTone(filmId, tone);
	return tone;
}
