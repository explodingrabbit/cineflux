// Film tone: the six mood axes a film is scored on and the display copy for
// them. Deliberately independent of the watchlist domain — consumed by the
// watchlist's own mood filter but also, e.g., the film detail page's own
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
// grid and summary pill and by the film detail page's own tone display
// (describeFilmTone below), so their labels can't drift apart.
export const MOOD_AXIS_LABELS: Record<MoodAxis, { negative: string; positive: string; legend: string }> = {
	energy: { negative: 'Slow burn', positive: 'Fast paced', legend: 'Energy' },
	impact: { negative: 'Bleak', positive: 'Hopeful', legend: 'Impact' },
	world: { negative: 'Grounded', positive: 'Fantastical', legend: 'World' },
	stimulus: { negative: 'Naturalistic', positive: 'Stylised', legend: 'Stimulus' },
	tone: { negative: 'Earnest', positive: 'Ironic', legend: 'Tone' },
	logic: { negative: 'Straightforward', positive: 'Surreal', legend: 'Logic' },
};

export type MoodPole = 'negative' | 'positive';

export type FilmToneTag = { axis: MoodAxis; pole: MoodPole; label: string; strength: number };

// Every nonzero axis of a film's own tone, strongest first — for the film
// detail page's own "here's this film's tone" display, which has no filter
// in play. A balanced (0) axis contributes nothing to show, since the
// scoring prompt asks for 0 to mean a genuinely balanced score, not "unset".
export const describeFilmTone = (tone: FilmTone): FilmToneTag[] =>
	MOOD_AXES.filter(axis => tone[axis] !== 0)
		.sort((a, b) => Math.abs(tone[b]) - Math.abs(tone[a]))
		.map(axis => {
			const pole: MoodPole = tone[axis] < 0 ? 'negative' : 'positive';
			return { axis, pole, label: MOOD_AXIS_LABELS[axis][pole], strength: Math.abs(tone[axis]) };
		});
