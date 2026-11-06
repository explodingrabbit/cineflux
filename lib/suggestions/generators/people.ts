import 'server-only';
import { getFilmData, getFilmDetails, type CrewMember, type FilmDetails } from '@/lib/tmdb/film';
import { getPersonMovieCredits, type PersonMovieCredit } from '@/lib/tmdb/person';
import { getCachedPersonFilmography, putCachedPersonFilmography } from '@/lib/cache/dynamodb';
import type { PersonPoolFilm, PersonRole, SuggestionFilm, SuggestionGroup } from '../types';
import { isEligibleTmdbFilm, weightedRating } from '../tmdb-ranking';

// Writer leaves out Story/Novel credits, which TMDB records inconsistently.
export const ROLE_JOBS: Record<PersonRole, string[]> = {
	director: ['Director'],
	writer: ['Screenplay', 'Writer'],
	cinematographer: ['Director of Photography'],
	composer: ['Original Music Composer'],
};

// Priority order: drives primary-role selection in pickKeyPeople, the
// credit-line role order in curateFilmography, and group display order.
export const ROLE_PRIORITY: PersonRole[] = ['director', 'writer', 'cinematographer', 'composer'];

// Per-film credit-line label for each role, joined with " · " in
// ROLE_PRIORITY order — e.g. "Directed · Written" for a writer-director's
// own film.
const ROLE_CREDIT_LABELS: Record<PersonRole, string> = {
	director: 'Directed',
	writer: 'Written',
	cinematographer: 'Cinematography',
	composer: 'Score',
};

const ROLE_VERBS: Record<PersonRole, string> = {
	director: 'directed',
	writer: 'wrote',
	cinematographer: 'shot',
	composer: 'scored',
};

export const MAX_PEOPLE_PER_ROLE = 2;
export const MAX_GROUPS = 6;
// Rating decides which films make the pool and relevance orders it, so
// ranking by relevance can't surface a poorly-attested film.
export const FILMOGRAPHY_POOL_SIZE = 20;
export const MAX_FILMS_PER_GROUP = 12;
export const MIN_FILMS_PER_GROUP = 2;
export const SHORT_FILM_MAX_MINUTES = 40;

export type KeyPerson = { personId: number; name: string; roles: PersonRole[] };

type KeyPersonCandidate = { personId: number; name: string };

// First MAX_PEOPLE_PER_ROLE distinct people (in TMDB crew order) credited
// with any of this role's jobs on the seed film.
function pickPeopleForRole(crew: CrewMember[], role: PersonRole): KeyPersonCandidate[] {
	const jobs = ROLE_JOBS[role];
	const picked: KeyPersonCandidate[] = [];
	const seen = new Set<number>();
	for (const member of crew) {
		if (!jobs.includes(member.job)) continue;
		if (seen.has(member.id)) continue;
		seen.add(member.id);
		picked.push({ personId: member.id, name: member.name });
		if (picked.length >= MAX_PEOPLE_PER_ROLE) break;
	}
	return picked;
}

// One KeyPerson per person (not per credit) — a writer-director collapses
// to a single entry with both roles, in priority order.
export function pickKeyPeople(crew: CrewMember[]): KeyPerson[] {
	const byPerson = new Map<number, KeyPerson>();
	const order: KeyPerson[] = [];

	for (const role of ROLE_PRIORITY) {
		for (const { personId, name } of pickPeopleForRole(crew, role)) {
			const existing = byPerson.get(personId);
			if (existing) {
				existing.roles.push(role);
				continue;
			}
			const person: KeyPerson = { personId, name, roles: [role] };
			byPerson.set(personId, person);
			order.push(person);
		}
	}

	// `order` is already sorted by primary-role priority (major) then
	// first-appearance order (minor) by construction: a person is pushed
	// only the first time they're seen, which happens while processing
	// their highest-priority role (ROLE_PRIORITY is walked in order), in
	// that role's own crew order — no separate sort step needed.
	return order.slice(0, MAX_GROUPS);
}


export type CurateFilmographyOptions = {
	seedFilmId: number;
	// Injectable for deterministic tests; defaults to the real current date.
	today?: Date;
};

const jobsForRoles = (roles: PersonRole[]): Set<string> => {
	const jobs = new Set<string>();
	for (const role of roles) {
		for (const job of ROLE_JOBS[role]) jobs.add(job);
	}
	return jobs;
};

const rolesMatchedByJob = (job: string, roles: PersonRole[]): PersonRole[] =>
	ROLE_PRIORITY.filter(role => roles.includes(role) && ROLE_JOBS[role].includes(job));

// Curates a person's own movie_credits.crew into their best-rated films,
// in weighted-rating order. The pool doesn't depend on which film is being
// viewed (beyond leaving that film out of it), so it can be cached per
// person. Pure — no TMDB/network calls — so it's unit-testable without
// mocks. The final runtime filter (dropping short films) is deliberately
// NOT done here: it needs a per-film TMDB lookup, which is the caller's
// (I/O) job.
export function curateFilmography(
	crew: PersonMovieCredit[],
	roles: PersonRole[],
	{ seedFilmId, today = new Date() }: CurateFilmographyOptions
): PersonPoolFilm[] {
	const matchedJobs = jobsForRoles(roles);

	// Collapse by film id first — a person with two matching credits on one
	// film (e.g. a writer-director crediting both jobs on the same title)
	// yields one film whose credit line lists every matched role.
	const byFilm = new Map<number, { credit: PersonMovieCredit; matchedRoles: Set<PersonRole> }>();
	for (const credit of crew) {
		if (!credit.job || !matchedJobs.has(credit.job)) continue;
		const matched = rolesMatchedByJob(credit.job, roles);
		const existing = byFilm.get(credit.id);
		if (existing) {
			matched.forEach(role => existing.matchedRoles.add(role));
		} else {
			byFilm.set(credit.id, { credit, matchedRoles: new Set(matched) });
		}
	}

	const todayStr = today.toISOString().slice(0, 10);

	const eligible = [...byFilm.values()].filter(({ credit }) => isEligibleTmdbFilm(credit, seedFilmId, todayStr));

	eligible.sort((a, b) => (
		weightedRating(b.credit.vote_average, b.credit.vote_count) - weightedRating(a.credit.vote_average, a.credit.vote_count)
	));

	return eligible.slice(0, FILMOGRAPHY_POOL_SIZE).map(({ credit, matchedRoles }) => ({
		title: credit.title!,
		release_year: credit.release_date!.slice(0, 4),
		reason: ROLE_PRIORITY.filter(role => matchedRoles.has(role)).map(role => ROLE_CREDIT_LABELS[role]).join(' · '),
		id: credit.id,
		poster_path: credit.poster_path ?? null,
		backdrop_path: credit.backdrop_path ?? null,
		genre_ids: credit.genre_ids ?? [],
	}));
}

const toSuggestionFilm = (film: PersonPoolFilm): SuggestionFilm => ({
	title: film.title,
	release_year: film.release_year,
	reason: film.reason,
	id: film.id,
	poster_path: film.poster_path,
	backdrop_path: film.backdrop_path,
});

// Jaccard similarity of two genre sets, 0 when either is empty.
const genreOverlap = (filmGenreIds: number[], seedGenreIds: number[]): number => {
	const seed = new Set(seedGenreIds);
	const film = new Set(filmGenreIds);
	if (seed.size === 0 || film.size === 0) return 0;
	const shared = [...film].filter(id => seed.has(id)).length;
	return shared / (seed.size + film.size - shared);
};

// Most relevant first, where relevance is genre overlap with the viewed
// film. The sort is stable, so films with equal overlap keep the pool's
// rating order — which is also the whole order when the viewed film has no
// genres.
export function rankByRelevance(pool: PersonPoolFilm[], seedGenreIds: number[]): PersonPoolFilm[] {
	return pool
		.map(film => ({ film, overlap: genreOverlap(film.genre_ids, seedGenreIds) }))
		.sort((a, b) => b.overlap - a.overlap)
		.map(({ film }) => film);
}

const joinWithAnd = (items: string[]): string => {
	if (items.length <= 1) return items[0] ?? '';
	return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
};

type RelevanceSeed = Pick<FilmDetails, 'title' | 'genres'>;

// A pooled film's stored reason is only its credit line, since the pool
// can't depend on the viewed film. The genres it shares with that film are
// added here, in the viewed film's own genre order.
const buildFilmReason = (film: PersonPoolFilm, seed: RelevanceSeed): string => {
	const shared = seed.genres.filter(genre => film.genre_ids.includes(genre.id)).map(genre => genre.name);
	return shared.length === 0 ? film.reason : `${film.reason} · Shares ${joinWithAnd(shared)} with ${seed.title}`;
};

// The films a group shows: the most relevant ones from one person's pool.
export function pickGroupFilms(pool: PersonPoolFilm[], seed: RelevanceSeed): SuggestionFilm[] {
	return rankByRelevance(pool, seed.genres.map(genre => genre.id))
		.slice(0, MAX_FILMS_PER_GROUP)
		.map(film => ({ ...toSuggestionFilm(film), reason: buildFilmReason(film, seed) }));
}

export function buildPeopleExplanation(name: string, movieTitle: string, roles: PersonRole[]): string {
	const verbs = ROLE_PRIORITY.filter(role => roles.includes(role)).map(role => ROLE_VERBS[role]);
	return `${name} ${joinWithAnd(verbs)} ${movieTitle}. More of their work, most relevant first.`;
}

const RUNTIME_CHECK_CONCURRENCY = 8;

async function mapWithConcurrencyLimit<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const results: R[] = new Array(items.length);
	let nextIndex = 0;
	async function worker() {
		while (nextIndex < items.length) {
			const index = nextIndex++;
			results[index] = await fn(items[index]);
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
	return results;
}

// Drops a film whose runtime is known and under SHORT_FILM_MAX_MINUTES.
// Unknown runtime (TMDB's 0/missing, or a failed lookup) fails open —
// kept, not dropped — and a dropped short is never backfilled with another
// film, so a group occasionally showing fewer than MAX_FILMS_PER_GROUP is
// expected, not a bug.
export async function filterOutShortFilms<T extends SuggestionFilm>(films: T[], callCounter: { count: number } = { count: 0 }): Promise<T[]> {
	const withRuntime = await mapWithConcurrencyLimit(films, RUNTIME_CHECK_CONCURRENCY, async film => {
		let runtime: number | undefined;
		try {
			callCounter.count += 1;
			runtime = (await getFilmDetails(String(film.id))).runtime;
		} catch (error) {
			console.warn(`[film-suggestions] people tab: runtime lookup failed for "${film.title}" (id ${film.id}) — keeping it (fail-open)`, error);
		}
		return { film, runtime };
	});

	return withRuntime
		.filter(({ runtime }) => !(runtime !== undefined && runtime > 0 && runtime < SHORT_FILM_MAX_MINUTES))
		.map(({ film }) => film);
}

// One person's curated, runtime-filtered pool — cached by person + role
// set so a cache hit costs a single DynamoDB read and zero TMDB calls, even
// across different films sharing this person.
async function fetchPersonFilms(person: KeyPerson, seedFilmId: number, callCounter: { count: number }): Promise<PersonPoolFilm[]> {
	// Priority order already, since KeyPerson.roles is built that way —
	// same role set always produces the same key (e.g. "director+writer").
	const rolesKey = person.roles.join('+');

	const cached = await getCachedPersonFilmography(person.personId, rolesKey);
	if (cached) return cached;

	callCounter.count += 1;
	const credits = await getPersonMovieCredits(person.personId);
	const curated = curateFilmography(credits.crew, person.roles, { seedFilmId });
	const final = await filterOutShortFilms(curated, callCounter);

	await putCachedPersonFilmography(person.personId, rolesKey, final);
	return final;
}

// The I/O wrapper: resolves the seed film's key people, fetches/curates
// each one's filmography (in parallel, cache-first), and builds the final
// groups.
export async function generatePeopleGroups(
	movie: Awaited<ReturnType<typeof getFilmData>>['film'],
	credits: Awaited<ReturnType<typeof getFilmData>>['credits']
): Promise<SuggestionGroup[]> {
	const startedAt = Date.now();
	const callCounter = { count: 0 };

	const keyPeople = pickKeyPeople(credits.crew);

	// Promise.allSettled, not Promise.all — one person's TMDB failure must
	// drop only their own group, not the whole tab.
	const settled = await Promise.allSettled(
		keyPeople.map(person => fetchPersonFilms(person, movie.id, callCounter))
	);

	const groups: SuggestionGroup[] = [];
	settled.forEach((result, index) => {
		const person = keyPeople[index];
		if (result.status === 'rejected') {
			console.warn(
				`[film-suggestions] people tab: dropping "${person.name}" (id ${person.personId}) — filmography fetch failed`,
				result.reason
			);
			return;
		}

		const films = pickGroupFilms(result.value, movie);
		// A debut director (etc.) simply doesn't get a group, rather than
		// one with one or zero films in it.
		if (films.length < MIN_FILMS_PER_GROUP) return;

		groups.push({
			category: 'people',
			role: person.roles[0],
			roles: person.roles,
			personId: person.personId,
			title: person.name,
			explanation: buildPeopleExplanation(person.name, movie.title, person.roles),
			films,
		});
	});

	// In the same [film-suggestions] log family as the AI generators' cost
	// lines, so it shows up under the existing CloudWatch filter.
	console.info(
		`[film-suggestions] people tab for "${movie.title}" took ${Date.now() - startedAt}ms, ${callCounter.count} TMDB call(s), ${groups.length} group(s)`
	);

	return groups;
}
