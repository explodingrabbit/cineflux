import 'server-only';
import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';
import { estimateCost } from '@/lib/ai-cost';
import { getParameter, SSM_PARAMS } from '@/lib/ssm';
import { resolveTitleToTmdb } from '@/lib/tmdb/resolve';
import { normalizeTitle } from '@/lib/tmdb/normalize-title';
import { DISPLAY_KIND_LABELS, type SuggestionGroup, type SuggestionFilm, type LineageRelationship } from '../types';

// Full gpt-5.4, not the -mini used for Thematic. Tested side-by-side on an
// obscure title (She Freak, 1967 — documented as loosely remaking/drawing on
// Nightmare Alley and Freaks): mini knew of "Freaks" but buried it in
// cinematic_lineage, unable to place the specific documented connection;
// gpt-5.4 correctly split it into direct_source (Nightmare Alley) and
// direct_influence (Freaks). No amount of prompt tuning fixed this on mini —
// it's a knowledge-depth gap, not a categorization-instruction gap. The
// extra cost (~3.3x mini's per-token rate, see lib/ai-cost.ts) is
// acceptable here because Lineage is fetched lazily per tab-open and
// cached per film, unlike Thematic which fires on every page load.
const MODEL = "gpt-5.4";

const LINEAGE_INSTRUCTIONS = `
You are a film historian mapping a film's lineage — its documented and
plausible connections to other films, and nothing else. Do not mention
books, real-world events, movements, or filmmakers except as they relate to
another specific film.

Sort connections into exactly these four categories:

- direct_source: the film directly derives from another — a remake,
  reworking, or direct adaptation of a prior film's premise, plot, or
  characters. This includes loose, unofficial, or uncredited remakes, not
  just formal ones — if the film is documented or widely described as a
  version of an earlier film, even with different names, setting, or
  details changed, it belongs here. Not a shared genre or theme; an actual
  derivation.
- direct_influence: a specific earlier film that demonstrably influenced
  this one — something a critic, the director, or informed consensus has
  drawn a real line between, not just a film that merely resembles it.
- cinematic_lineage: earlier films that are part of the broader cinematic
  development leading to this one — a genre tradition, a director's
  recurring toolkit, a "school" the film belongs to — without claiming the
  filmmakers specifically drew on that exact film. This is where a shared
  tradition belongs; do not inflate it into a direct_influence claim, and
  do not use it as a hedge for a connection you can actually name — see
  below.
- potential_influence: LATER films this one plausibly influenced, where the
  connection is reasonable but not well-documented enough to call it
  direct. Reason forward cautiously — only include a film here if you have
  real basis to believe the influence plausible, not merely that they share
  a genre.

Categorize by the specificity of the connection you actually know, not by
how confident you are overall. If you know of a specific earlier film
that's documented or widely described as this film's direct source or a
direct influence, put it in direct_source or direct_influence even if the
film is obscure or the documentation is thin — do not downgrade a
connection you can name into cinematic_lineage just to hedge.
cinematic_lineage is for when you genuinely cannot point to one specific
film the connection runs through, not a safer fallback for a specific
connection you're unsure how to label.

An empty category is the correct output when a film genuinely has nothing
that belongs there — do not invent a connection to avoid returning an empty
array. This especially applies to direct_source (most films have none) and
potential_influence (requires real basis, not just genre similarity).

direct_source, direct_influence, and cinematic_lineage only ever contain
films released before the starting film — potential_influence is the only
category for a film released after it. Never place a later film in one of
the first three categories, even as a hedge or with a caveat in "reason" —
if a connection only makes sense in one direction, put it in the category
for that direction or leave it out, don't include it in the wrong one and
note the problem in the text. Also never list the same film in more than
one category — pick the single best-fitting one. This includes a film
known under multiple titles (an alternate release title, a regional title,
a translated title): treat those as one film and pick a single title and
category for it, not one entry per title.

For every connection, write "reason" in hedged, attributive language
("widely considered," "critics have noted," "generally cited as") rather
than presenting it as settled fact — except direct_source, which can state
the derivation plainly since it's the most documentable category.

For each of the four categories, once you've decided which films belong in
it, also write:
- A short, evocative title for the category as it applies to this specific
  film — 1 short phrase, not a restatement of the category's nature (not
  "Direct Influences" or "What It's Based On" — name what's actually
  distinctive about this film's connections in that category).
- 1–2 sentences explaining those films in relation to the starting film.
  Match the explanation's confidence to the category: direct_source can
  state the derivation as fact; direct_influence should stay in the hedged,
  attributive language already required above; cinematic_lineage must
  describe a shared tradition or context WITHOUT implying any one film
  specifically shaped this one; potential_influence must stay speculative
  about the later films, not treat it as settled.

Do not repeat the starting film's plot. Do not include the starting film
itself. Do not include remakes or sequels of the starting film unless they
are themselves a direct_source (i.e. the starting film is the later work).
`;

function buildLineagePrompt({
	title,
	releaseYear,
	director,
	genres,
}: {
	title: string;
	releaseYear: string | undefined;
	director: string | null;
	genres: string[];
}): string {
	return `${LINEAGE_INSTRUCTIONS}

Movie: ${title} (${releaseYear})
Director: ${director}
Genres: ${genres.join(", ")}
`;
}

// Fixed order regardless of what the model returns keys in, and regardless
// of which categories are populated — the taxonomy's order is part of its
// meaning (confidence descending, source → influence → lineage → forward).
const RELATIONSHIP_ORDER: LineageRelationship[] = [
	'direct_source',
	'direct_influence',
	'cinematic_lineage',
	'potential_influence',
];

export async function generateLineageGroups(
	movie: Awaited<ReturnType<typeof getFilmData>>['film'],
	credits: Awaited<ReturnType<typeof getFilmData>>['credits']
): Promise<SuggestionGroup[]> {
	const director = credits.crew.find((c: CrewMember) => c.job === 'Director');

	const apiKey = await getParameter(SSM_PARAMS.OPENAI_API_KEY);
	const client = new OpenAI({ apiKey });

	const prompt = buildLineagePrompt({
		title: movie.title,
		releaseYear: movie.release_date?.slice(0, 4),
		director: director?.name || null,
		genres: movie.genres.map((g: { name: string }) => g.name),
	});

	const startedAt = Date.now();
	const aiRes = await client.chat.completions.create({
		model: MODEL,
		messages: [
			{ role: "system", content: "You generate JSON film lineage data only." },
			{ role: "user", content: prompt },
		],
		// Lower than Thematic's 0.7 — lineage claims are closer to
		// factual/historical territory than Thematic's interpretive
		// groupings, and hallucinated lineage is a worse failure than a
		// boring thematic pick.
		temperature: 0.5,
		functions: [{
			name: 'generate_film_lineage',
			description: "Sort a film's documented and plausible film-to-film connections into four relationship categories by confidence.",
			parameters: {
				type: 'object',
				properties: Object.fromEntries(
					RELATIONSHIP_ORDER.map((rel) => [rel, {
						type: 'object',
						properties: {
							title: { type: 'string', minLength: 1, maxLength: 100 },
							explanation: { type: 'string', minLength: 20, maxLength: 300 },
							films: {
								type: 'array',
								minItems: 0,
								maxItems: rel === 'direct_source' ? 3 : 6,
								items: {
									type: 'object',
									properties: {
										title: { type: 'string', minLength: 1 },
										release_year: { type: 'string', pattern: '^\\d{4}$' },
										reason: { type: 'string', minLength: 10, maxLength: 200 },
									},
									required: ['title', 'release_year', 'reason'],
								},
							},
						},
						required: ['title', 'explanation', 'films'],
					}])
				),
				required: RELATIONSHIP_ORDER,
			},
		}],
		function_call: { name: 'generate_film_lineage' },
	});

	const cost = estimateCost(MODEL, aiRes.usage);
	const costLabel = cost === null ? "cost unknown" : `~$${cost.toFixed(5)}`;
	console.info(
		`[film-suggestions] lineage OpenAI call for "${movie.title}" took ${Date.now() - startedAt}ms, ${costLabel}`
	);

	const call = aiRes.choices[0]?.message?.function_call;
	const parsed = JSON.parse(call?.arguments ?? '{}') as Record<
		LineageRelationship,
		{ title: string; explanation: string; films: SuggestionFilm[] }
	>;

	const movieYear = parseInt(movie.release_date?.slice(0, 4) ?? '', 10);

	// The same film can be named under two different titles across
	// categories (e.g. "Mad Max 2" vs. its US release title "The Road
	// Warrior") — a string-based dedup key can't catch that, so resolve
	// every candidate to a TMDB id first and dedupe by that when resolution
	// succeeds, falling back to the normalized title when it doesn't (TMDB
	// has no entry, or the search errored).
	const allCandidates = RELATIONSHIP_ORDER.flatMap((relationship) => parsed[relationship]?.films ?? []);
	const resolutions = await Promise.all(allCandidates.map((film) => resolveTitleToTmdb(film.title, film.release_year)));
	const resolvedByFilm = new Map(allCandidates.map((film, i) => [film, resolutions[i]]));

	const seenFilms = new Set<string>();

	// Always return all four groups, even empty ones — PathSection already
	// hides a group with zero resolved films, so there's no need to filter
	// here, and keeping all four keeps the fixed order simple.
	return RELATIONSHIP_ORDER.map((relationship) => {
		const films = (parsed[relationship]?.films ?? []).filter((film) => {
			const resolved = resolvedByFilm.get(film);
			const key = resolved ? `tmdb:${resolved.id}` : `title:${normalizeTitle(film.title)}|${film.release_year}`;
			if (seenFilms.has(key)) {
				console.warn(`[film-suggestions] lineage for "${movie.title}" dropped "${film.title}" (${film.release_year}) from ${relationship} — same film (${resolved ? `tmdb id ${resolved.id}` : 'title match'}) already used in an earlier category`);
				return false;
			}

			// The prompt tells the model direct_source/direct_influence/
			// cinematic_lineage are earlier-only and potential_influence is
			// later-only, but that's not reliably enforced — observed once
			// naming a later film as cinematic_lineage with the reason text
			// "Although later, ignore this". Don't trust wording alone for a
			// constraint this checkable; drop violations deterministically.
			const filmYear = parseInt(film.release_year, 10);
			if (!Number.isNaN(movieYear) && !Number.isNaN(filmYear)) {
				const isBackwards = relationship === 'potential_influence' ? filmYear < movieYear : filmYear > movieYear;
				if (isBackwards) {
					console.warn(`[film-suggestions] lineage for "${movie.title}" (${movieYear}) dropped "${film.title}" (${film.release_year}) from ${relationship} — wrong side of the release date`);
					return false;
				}
			}

			seenFilms.add(key);
			return true;
		});

		return {
			category: 'lineage' as const,
			relationship,
			title: parsed[relationship]?.title || DISPLAY_KIND_LABELS[relationship],
			explanation: parsed[relationship]?.explanation || `Films connected to ${movie.title} in this category.`,
			films,
		};
	});
}
