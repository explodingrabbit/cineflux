import { MOOD_AXES, MOOD_AXIS_LABELS, type FilmTone, type MoodAxis } from '@/lib/tone';
import type { WatchlistEntry } from './index';

// Re-exported for every existing consumer that reaches these via
// '@/lib/watchlist' — the definitions themselves now live in lib/tone.ts,
// independent of the watchlist domain (see its own file comment for why).
export { MOOD_AXES, MOOD_AXIS_LABELS, type FilmTone, type MoodAxis };

// -1/1 = which pole of the axis is picked, 0 = "Any" (axis not filtered).
export type MoodFilter = Record<MoodAxis, -1 | 0 | 1>;

export const EMPTY_MOOD_FILTER: MoodFilter = {
	energy: 0,
	impact: 0,
	world: 0,
	stimulus: 0,
	tone: 0,
	logic: 0,
};

// A film with no tone score at all can't match any active filter — there's
// nothing to check it against. 0 is treated as a genuine "balanced" score
// (the scoring prompt asks for that explicitly), so a picked pole requires a
// strict sign match rather than a >=1 magnitude threshold.
const axisMatches = (entry: WatchlistEntry, filter: MoodFilter, axis: MoodAxis): boolean => {
	const pick = filter[axis];
	if (pick === 0 || !entry.tone) return false;
	const score = entry.tone[axis];
	return pick === -1 ? score < 0 : score > 0;
};

const matchedMoodAxes = (entry: WatchlistEntry, filter: MoodFilter): MoodAxis[] =>
	MOOD_AXES.filter(axis => axisMatches(entry, filter, axis));

// How many axes the current filter has picked. Shared by matchesMoodFilter,
// isFullMoodMatch, and the "2+ picks" check that gates queue grouping in
// WatchlistPanel.
export const pickedMoodAxisCount = (filter: MoodFilter): number =>
	MOOD_AXES.filter(axis => filter[axis] !== 0).length;

// Picked axes are OR'd together — a film only needs to hit one of the
// selected moods to qualify — since requiring every axis at once made
// multi-mood filters collapse to near-empty results.
export const matchesMoodFilter = (entry: WatchlistEntry, filter: MoodFilter): boolean => {
	if (pickedMoodAxisCount(filter) === 0) return true;
	if (!entry.tone) return false;

	return matchedMoodAxes(entry, filter).length > 0;
};

// Whether an entry matches every picked axis, not just some of them. Used to
// split OR'd matches into "full match" vs "partial match" groups once 2+ axes
// are picked — at 0 or 1 picks "some" and "every" are the same concept, so
// callers should only branch on this once pickedMoodAxisCount(filter) >= 2.
export const isFullMoodMatch = (entry: WatchlistEntry, filter: MoodFilter): boolean => {
	const pickedCount = pickedMoodAxisCount(filter);
	return pickedCount === 0 || matchedMoodAxes(entry, filter).length === pickedCount;
};

export const isMoodFilterActive = (filter: MoodFilter): boolean =>
	MOOD_AXES.some(axis => filter[axis] !== 0);

// How strongly a film leans toward the picked poles. Since matchesMoodFilter
// OR's axes together, a picked axis is no longer guaranteed to be on the
// right side of zero for an entry that passes — an axis the film misses
// contributes nothing, so films matching more of the selected moods (and
// matching them more strongly) rank above films that only hit one. Used to
// rank matches, not to decide them.
export const moodMatchStrength = (entry: WatchlistEntry, filter: MoodFilter): number =>
	matchedMoodAxes(entry, filter).reduce((total, axis) => total + Math.abs(entry.tone![axis]), 0);

export type MatchedMoodTag = { label: string; strength: number };

// The human-readable pole label (plus how strongly the film leans on that
// axis) for each axis a film actually matched, strongest lean first — for
// showing "why" a row matched, alongside moodMatchStrength's aggregate "how
// well" it matched overall. strength is always 1 or 2, since scoreFilmTone
// scores every axis as an integer from -2 to 2 and a tag is only ever shown
// for a nonzero score.
export const matchedMoodTags = (entry: WatchlistEntry, filter: MoodFilter): MatchedMoodTag[] =>
	matchedMoodAxes(entry, filter)
		.sort((a, b) => Math.abs(entry.tone![b]) - Math.abs(entry.tone![a]))
		.map(axis => ({
			label: filter[axis] === -1 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive,
			strength: Math.abs(entry.tone![axis]),
		}));

// The human-readable pole label for each picked mood axis, regardless of
// whether any entry matches it — for the results-view summary pill, which no
// longer knows about MoodFilter directly (see FilterSummaryPill.tsx).
export const pickedMoodLabels = (filter: MoodFilter): string[] =>
	MOOD_AXES.filter(axis => filter[axis] !== 0)
		.map(axis => (filter[axis] === -1 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive));
