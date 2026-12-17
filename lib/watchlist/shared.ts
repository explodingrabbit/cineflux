import type { FilmTone } from '@/lib/tone';
import type { WatchlistProvider } from './providers';

// One film on a shared watchlist, as the public route sends it. Nothing about
// the sharer: no dates, watched state or region.
export type SharedFilm = {
	filmId: number;
	title: string;
	year: number | null;
	posterPath: string | null;
	genres?: string[];
	// Minutes.
	runtime?: number;
	tone?: FilmTone;
};

// Keyed by filmId.
export type SharedFilmProviders = Record<number, WatchlistProvider[]>;
