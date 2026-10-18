import { EMPTY_GENRE_FILTER, isGenreFilterActive, type GenreFilter } from './genre';
import { EMPTY_MOOD_FILTER, isMoodFilterActive, type MoodFilter } from './mood';
import { EMPTY_PROVIDER_FILTER, isProviderFilterActive, type ProviderFilter } from './providers';

export type WatchlistFilters = {
	mood: MoodFilter;
	genre: GenreFilter;
	provider: ProviderFilter;
};

export const NO_FILTERS: WatchlistFilters = {
	mood: EMPTY_MOOD_FILTER,
	genre: EMPTY_GENRE_FILTER,
	provider: EMPTY_PROVIDER_FILTER,
};

export const isAnyFilterActive = (filters: WatchlistFilters): boolean =>
	isMoodFilterActive(filters.mood) || isGenreFilterActive(filters.genre) || isProviderFilterActive(filters.provider);

// Switches the provider filter off without forgetting which providers were
// picked.
export const clearedFilters = (filters: WatchlistFilters): WatchlistFilters => ({
	mood: EMPTY_MOOD_FILTER,
	genre: EMPTY_GENRE_FILTER,
	provider: { ...filters.provider, enabled: false },
});
