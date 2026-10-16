import { MOOD_AXES, MOOD_AXIS_LABELS, type FilmTone, type FilmToneTag, type MoodAxis, type MoodPole } from '@/lib/tone';
import type { WatchlistEntry } from './index';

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
const leansToward = (entry: WatchlistEntry, axis: MoodAxis, pole: -1 | 1): boolean => {
	if (!entry.tone) return false;
	const score = entry.tone[axis];
	return pole === -1 ? score < 0 : score > 0;
};

const axisMatches = (entry: WatchlistEntry, filter: MoodFilter, axis: MoodAxis): boolean => {
	const pick = filter[axis];
	return pick !== 0 && leansToward(entry, axis, pick);
};

export type MoodPoleCounts = Record<MoodAxis, { negative: number; positive: number }>;

// How many entries would match picking each pole on its own. Since picked
// axes are OR'd, picking one pole never changes another pole's count.
export const moodPoleCounts = (entries: WatchlistEntry[]): MoodPoleCounts =>
	Object.fromEntries(
		MOOD_AXES.map(axis => [
			axis,
			{
				negative: entries.filter(entry => leansToward(entry, axis, -1)).length,
				positive: entries.filter(entry => leansToward(entry, axis, 1)).length,
			},
		])
	) as MoodPoleCounts;

const matchedMoodAxes = (entry: WatchlistEntry, filter: MoodFilter): MoodAxis[] =>
	MOOD_AXES.filter(axis => axisMatches(entry, filter, axis));

const pickedMoodAxes = (filter: MoodFilter): MoodAxis[] =>
	MOOD_AXES.filter(axis => filter[axis] !== 0);

// Only meaningful for a picked axis.
const pickedPole = (filter: MoodFilter, axis: MoodAxis): MoodPole =>
	filter[axis] === -1 ? 'negative' : 'positive';

export const isMoodFilterActive = (filter: MoodFilter): boolean =>
	pickedMoodAxes(filter).length > 0;

// Picked axes are OR'd together — a film only needs to hit one of the
// selected moods to qualify — since requiring every axis at once made
// multi-mood filters collapse to near-empty results.
export const matchesMoodFilter = (entry: WatchlistEntry, filter: MoodFilter): boolean => {
	if (!isMoodFilterActive(filter)) return true;
	if (!entry.tone) return false;

	return matchedMoodAxes(entry, filter).length > 0;
};

// How strongly a film leans toward the picked poles. Since matchesMoodFilter
// OR's axes together, a picked axis is no longer guaranteed to be on the
// right side of zero for an entry that passes — an axis the film misses
// contributes nothing, so films matching more of the selected moods (and
// matching them more strongly) rank above films that only hit one. Used to
// rank matches, not to decide them.
export const moodMatchStrength = (entry: WatchlistEntry, filter: MoodFilter): number =>
	matchedMoodAxes(entry, filter).reduce((total, axis) => total + Math.abs(entry.tone![axis]), 0);

// The human-readable pole label (plus how strongly the film leans on that
// axis) for each axis a film actually matched, strongest lean first — for
// showing "why" a row matched, alongside moodMatchStrength's aggregate "how
// well" it matched overall. strength is always 1 or 2, since every axis is
// scored as an integer from -2 to 2 and a tag is only ever shown for a
// nonzero score.
export const matchedMoodTags = (entry: WatchlistEntry, filter: MoodFilter): FilmToneTag[] =>
	matchedMoodAxes(entry, filter)
		.sort((a, b) => Math.abs(entry.tone![b]) - Math.abs(entry.tone![a]))
		.map(axis => {
			const pole = pickedPole(filter, axis);
			return { axis, pole, label: MOOD_AXIS_LABELS[axis][pole], strength: Math.abs(entry.tone![axis]) };
		});

// The human-readable pole label for each picked mood axis, regardless of
// whether any entry matches it — for the results-view summary pill.
export const pickedMoodLabels = (filter: MoodFilter): string[] =>
	pickedMoodAxes(filter).map(axis => MOOD_AXIS_LABELS[axis][pickedPole(filter, axis)]);
