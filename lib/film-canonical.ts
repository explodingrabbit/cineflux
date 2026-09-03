import OpenAI from 'openai';
import { getFilmData, type CrewMember } from '@/lib/tmdb/film';
import type { SuggestionGroup, SuggestionFilm } from '@/lib/suggestion-types';

export async function generateCanonicalGroup(
	movie: Awaited<ReturnType<typeof getFilmData>>['film'],
	credits: Awaited<ReturnType<typeof getFilmData>>['credits']
): Promise<SuggestionGroup | null> {
	const director = credits.crew.find((c: CrewMember) => c.job === 'Director');

	const apiKey = process.env.OPENAI_API_KEY;
	if (!apiKey) throw new Error('OPENAI_API_KEY is not configured');
	const client = new OpenAI({ apiKey });

	const prompt = `
You are a film historian with deep knowledge of cinema lineage — direct influences,
acknowledged homages, remakes, and films widely recognized by critics and
filmmakers as companion pieces to one another.

Given a starting film, determine whether there is a genuinely well-established
canonical connection to another film: the kind of pairing a knowledgeable critic
or film historian would name without hesitation, not a resemblance you are
constructing for this task.

A candidate qualifies only if it fits one of these categories:
(a) Explicit citation or acknowledged influence — the filmmakers have discussed
    the connection, or it is widely documented in film criticism/scholarship.
(b) Direct remake, sequel-in-spirit, or structural twin — the same core premise,
    mechanism, or plot architecture, not just a shared theme or mood.

Do not include a candidate that only qualifies as a loose thematic echo, a shared
genre, or a surface-level similarity — that kind of connection belongs to a
different, more subjective category and should not be forced in here.

It is expected and normal for most films to have NO qualifying connection. Do
not stretch a weaker resemblance into a canonical claim just to produce output.
Returning an empty list is the correct outcome more often than not.

If you reference a documented fact (e.g. a director's stated influence), describe
it in general terms (e.g. "widely cited as," "the director has spoken about")
rather than inventing a specific quote, date, or interview — do not fabricate
attributions.

Movie: ${movie.title} (${movie.release_date?.slice(0, 4)})
Director: ${director?.name || 'unknown'}
Genres: ${movie.genres.map(g => g.name).join(', ')}
`;

	const startedAt = Date.now();
	const aiRes = await client.chat.completions.create({
		model: 'gpt-5.1',
		messages: [
			{ role: 'system', content: 'You generate JSON canonical film connections only.' },
			{ role: 'user', content: prompt },
		],
		temperature: 0.4, // lower than thematic's 0.7 — this category wants
		                   // consistency/conservatism, not variety
		functions: [{
			name: 'generate_canonical_connections',
			description: 'Identify well-established canonical connections to the starting film, if any',
			parameters: {
				type: 'object',
				properties: {
					canonical_connections: {
						type: 'array',
						minItems: 0,
						maxItems: 3,
						items: {
							type: 'object',
							properties: {
								title: { type: 'string', minLength: 1 },
								release_year: { type: 'string', pattern: '^\\d{4}$' },
								basis: {
									type: 'string',
									enum: ['citation_or_influence', 'remake_or_structural_twin'],
								},
								reason: { type: 'string', minLength: 20, maxLength: 180 },
							},
							required: ['title', 'release_year', 'basis', 'reason'],
						},
					},
				},
				required: ['canonical_connections'],
			},
		}],
		function_call: { name: 'generate_canonical_connections' },
	});
	console.info(`[film-suggestions] canonical OpenAI call for "${movie.title}" took ${Date.now() - startedAt}ms`);

	const raw = aiRes.choices[0].message?.function_call?.arguments ?? '';
	const parsed = JSON.parse(raw) as { canonical_connections: SuggestionFilm[] };

	if (!parsed.canonical_connections || parsed.canonical_connections.length === 0) {
		return null; // no qualifying connection — this is the expected common case
	}

	return {
		category: 'canonical',
		title: 'Canonical Connections',
		explanation: `Films widely recognized as direct influences, homages, or structural companions to ${movie.title}.`,
		films: parsed.canonical_connections,
	};
}
