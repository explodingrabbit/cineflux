// Film tone: the six mood axes a film is scored on (see ./score.ts's
// scoreFilmTone for how) and the display copy for them. Deliberately
// independent of the watchlist domain — consumed by the watchlist's own mood
// filter (lib/watchlist/index.ts) but also, e.g., the film detail page's own
// tone display, which has nothing to do with watchlists.
export type FilmTone = {
	energy: number;
	impact: number;
	world: number;
	stimulus: number;
	tone: number;
	logic: number;
	confidence: 'high' | 'medium' | 'low';
};

export const MOOD_AXES = ['energy', 'impact', 'world', 'stimulus', 'tone', 'logic'] as const;
export type MoodAxis = (typeof MOOD_AXES)[number];

// Single source of truth for axis copy — read by the watchlist's mood filter
// grid and summary pill (lib/watchlist/index.ts) and by the film detail
// page's own tone display (describeFilmTone below), so their labels can't
// drift apart.
export const MOOD_AXIS_LABELS: Record<MoodAxis, { negative: string; positive: string; legend: string }> = {
	energy: { negative: 'Slow burn', positive: 'Fast paced', legend: 'Energy' },
	impact: { negative: 'Bleak', positive: 'Hopeful', legend: 'Impact' },
	world: { negative: 'Grounded', positive: 'Fantastical', legend: 'World' },
	stimulus: { negative: 'Naturalistic', positive: 'Stylised', legend: 'Stimulus' },
	tone: { negative: 'Earnest', positive: 'Ironic', legend: 'Tone' },
	logic: { negative: 'Straightforward', positive: 'Surreal', legend: 'Logic' },
};

export type FilmToneTag = { label: string; strength: number };

// Every nonzero axis of a film's own tone, strongest first — for the film
// detail page's own "here's this film's tone" display, which has no filter
// in play (contrast lib/watchlist/index.ts's matchedMoodTags, which only
// surfaces axes a watchlist MoodFilter picked and matched). A balanced (0)
// axis contributes nothing to show, since scoreFilmTone's own prompt asks
// for 0 to mean a genuinely balanced score, not "unset".
export const describeFilmTone = (tone: FilmTone): FilmToneTag[] =>
	MOOD_AXES.filter(axis => tone[axis] !== 0)
		.sort((a, b) => Math.abs(tone[b]) - Math.abs(tone[a]))
		.map(axis => ({
			label: tone[axis] < 0 ? MOOD_AXIS_LABELS[axis].negative : MOOD_AXIS_LABELS[axis].positive,
			strength: Math.abs(tone[axis]),
		}));
