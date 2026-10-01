import 'server-only';
import { getFilmData, getFilmDetails, type CrewMember } from '@/lib/tmdb/film';
import { getPersonMovieCredits, type PersonMovieCredit } from '@/lib/tmdb/person';
import { getCachedPersonFilmography, putCachedPersonFilmography } from '@/lib/cache/dynamodb';
import type { PersonRole, SuggestionFilm, SuggestionGroup } from '../types';

// --- Tunable constants, all in one place --------------------------------

// Director → Director; Writer → Screenplay/Writer (not Story/Novel — see
// plans/people-tab-plan.md's "Not doing", inconsistent in TMDB);
// Cinematographer → Director of Photography; Composer → Original Music
// Composer.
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

// Verb used in a group's generated explanation — see buildExplanation.
const ROLE_VERBS: Record<PersonRole, string> = {
	director: 'directed',
	writer: 'wrote',
	cinematographer: 'shot',
	composer: 'scored',
};

export const MAX_PEOPLE_PER_ROLE = 2;
export const MAX_GROUPS = 6;
export const MAX_FILMS_PER_GROUP = 6;
export const MIN_FILMS_PER_GROUP = 2;
export const SHORT_FILM_MAX_MINUTES = 40;

// Weighted-rating (IMDB-style Bayesian average) inputs — unbenchmarked
// starting guesses; see plans/people-tab-plan.md's "Open questions". Keep
// as named constants so they're easy to find and retune.
export const WEIGHTED_RATING_MIN_VOTES = 300; // m
export const WEIGHTED_RATING_GLOBAL_MEAN = 6.4; // C

// TMDB's genre id for "TV Movie" in its movie genre list.
export const TV_MOVIE_GENRE_ID = 10770;

// --- 3a. pickKeyPeople ----------------------------------------------------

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

// --- 3b. curateFilmography ------------------------------------------------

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

// IMDB-style Bayesian weighted rating: pulls a low-vote-count film's
// average toward the global mean, so a handful-of-votes 9.0 doesn't
// outrank a well-attested 7.8, and keeps obscure/short films out of the
// top slots without a per-film runtime lookup at this stage.
const weightedRating = (voteAverage: number, voteCount: number): number => {
	const v = voteCount;
	const m = WEIGHTED_RATING_MIN_VOTES;
	return (v / (v + m)) * voteAverage + (m / (v + m)) * WEIGHTED_RATING_GLOBAL_MEAN;
};

// Curates a person's own movie_credits.crew into the (up to 6) films their
// group will show, ranked by weighted rating. Pure — no TMDB/network calls
// — so it's unit-testable without mocks. The final runtime filter (dropping
// short films) is deliberately NOT done here: it needs a per-film TMDB
// lookup, which is the caller's (I/O) job — see generatePeopleGroups.
export function curateFilmography(
	crew: PersonMovieCredit[],
	roles: PersonRole[],
	{ seedFilmId, today = new Date() }: CurateFilmographyOptions
): SuggestionFilm[] {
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

	const eligible = [...byFilm.values()].filter(({ credit }) => {
		if (credit.id === seedFilmId) return false;
		if (credit.adult) return false;
		if (!credit.title) return false;
		// No poster_path so the client's title-search fallback in
		// useResolvedPathFilms never triggers for these (every other field
		// here is already TMDB-sourced and exact).
		if (!credit.poster_path) return false;
		// Unreleased films exist in TMDB with zero votes, which would
		// otherwise sort oddly via the weighted rating below.
		if (!credit.release_date || credit.release_date > todayStr) return false;
		if (credit.genre_ids?.includes(TV_MOVIE_GENRE_ID)) return false;
		return true;
	});

	eligible.sort((a, b) => (
		weightedRating(b.credit.vote_average, b.credit.vote_count) - weightedRating(a.credit.vote_average, a.credit.vote_count)
	));

	return eligible.slice(0, MAX_FILMS_PER_GROUP).map(({ credit, matchedRoles }) => ({
		title: credit.title!,
		release_year: credit.release_date!.slice(0, 4),
		reason: ROLE_PRIORITY.filter(role => matchedRoles.has(role)).map(role => ROLE_CREDIT_LABELS[role]).join(' · '),
		id: credit.id,
		poster_path: credit.poster_path ?? null,
		backdrop_path: credit.backdrop_path ?? null,
	}));
}

// English "and"-joined verb list for a group's explanation —
// "directed and wrote", "directed, wrote and shot". Role order, not
// alphabetical.
const joinVerbsWithAnd = (verbs: string[]): string => {
	if (verbs.length <= 1) return verbs[0] ?? '';
	return `${verbs.slice(0, -1).join(', ')} and ${verbs[verbs.length - 1]}`;
};

// A plain, template explanation — no AI anywhere in this tab (see
// plans/people-tab-plan.md). e.g. "Chris Nolan directed and wrote Oppenheimer.
// More of their work, highest-rated first."
export function buildPeopleExplanation(name: string, movieTitle: string, roles: PersonRole[]): string {
	const verbs = ROLE_PRIORITY.filter(role => roles.includes(role)).map(role => ROLE_VERBS[role]);
	return `${name} ${joinVerbsWithAnd(verbs)} ${movieTitle}. More of their work, highest-rated first.`;
}

// --- 3c. generatePeopleGroups — the I/O wrapper ---------------------------

// Concurrent getFilmDetails calls in flight during the runtime-check step,
// per plans/people-tab-plan.md ("around 6-8 at a time"). Not scripts/
// task-pool.ts's runPool — that's written for the developer-run data
// scripts under scripts/, and this needs to collect a mapped result per
// item (a runtime), not just run side effects — simple enough to inline.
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
export async function filterOutShortFilms(films: SuggestionFilm[], callCounter: { count: number } = { count: 0 }): Promise<SuggestionFilm[]> {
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

// One person's curated, runtime-filtered films — cached by person + role
// set (see lib/cache/dynamodb.ts) so a cache hit costs a single DynamoDB
// read and zero TMDB calls, even across different films sharing this
// person.
async function fetchPersonFilms(person: KeyPerson, seedFilmId: number, callCounter: { count: number }): Promise<SuggestionFilm[]> {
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
// groups. No AI anywhere in this path — see
// plans/people-tab-plan.md.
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

		const films = result.value;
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

	// No OpenAI call here, so no logCompletionCost — this is the
	// equivalent line for an all-TMDB generator, in the same
	// [film-suggestions] log family so it shows up under the existing
	// CloudWatch filter.
	console.info(
		`[film-suggestions] people tab for "${movie.title}" took ${Date.now() - startedAt}ms, ${callCounter.count} TMDB call(s), ${groups.length} group(s)`
	);

	return groups;
}
