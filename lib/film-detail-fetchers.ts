import type { FilmSuggestions } from '@/app/api/film/[id]/paths/route';
import type { SavedFilmPaths } from '@/app/api/film/cached-paths/route';
import type { FilmLineageResponse } from '@/app/api/film/[id]/lineage/route';
import type { FilmPeople } from '@/app/api/film/[id]/people/route';
import type { FilmRecommendations } from '@/app/api/film/[id]/recommendations/route';
import type { FilmDetails } from '@/app/api/film/[id]/route';
import type { Credits } from '@/app/api/film/[id]/credits/route';
import type { WatchProviders } from '@/app/api/film/[id]/watch-providers/route';
import type { FilmTone } from '@/lib/tone';
import {
	readCachedFilmPaths,
	writeCachedFilmPaths,
	readCachedFilmLineage,
	writeCachedFilmLineage,
	readCachedFilmPeople,
	writeCachedFilmPeople,
	readCachedFilmRecommendations,
	writeCachedFilmRecommendations,
} from '@/lib/cache/browser';

export const fetchFilmPaths = async ([, filmId]: [string, string]): Promise<FilmSuggestions> => {
	const cached = readCachedFilmPaths(filmId);
	if (cached) return cached;

	const response = await fetch(`/api/film/${filmId}/paths`);
	if (!response.ok) {
		throw new Error('Failed to fetch film paths');
	}
	const data: FilmSuggestions = await response.json();
	writeCachedFilmPaths(filmId, data);
	return data;
};

// Throws when the request fails, so the caller can tell "nothing saved"
// apart from "couldn't find out".
export const fetchSavedFilmPaths = async (filmIds: string[]): Promise<Record<string, FilmSuggestions>> => {
	const response = await fetch(`/api/film/cached-paths?ids=${filmIds.join(',')}`);
	if (!response.ok) {
		throw new Error('Failed to fetch saved film paths');
	}
	const { films }: SavedFilmPaths = await response.json();
	for (const [filmId, data] of Object.entries(films)) {
		writeCachedFilmPaths(filmId, data);
	}
	return films;
};

export const fetchFilmLineage = async ([, filmId]: [string, string]): Promise<FilmLineageResponse> => {
	const cached = readCachedFilmLineage(filmId);
	if (cached) return cached;

	const response = await fetch(`/api/film/${filmId}/lineage`);
	if (!response.ok) {
		throw new Error('Failed to fetch film lineage');
	}
	const data: FilmLineageResponse = await response.json();
	writeCachedFilmLineage(filmId, data);
	return data;
};

export const fetchFilmPeople = async ([, filmId]: [string, string]): Promise<FilmPeople> => {
	const cached = readCachedFilmPeople(filmId);
	if (cached) return cached;

	const response = await fetch(`/api/film/${filmId}/people`);
	if (!response.ok) {
		throw new Error('Failed to fetch film people');
	}
	const data: FilmPeople = await response.json();
	writeCachedFilmPeople(filmId, data);
	return data;
};

export const fetchFilmRecommendations = async ([, filmId]: [string, string]): Promise<FilmRecommendations> => {
	const cached = readCachedFilmRecommendations(filmId);
	if (cached) return cached;

	const response = await fetch(`/api/film/${filmId}/recommendations`);
	if (!response.ok) {
		throw new Error('Failed to fetch film recommendations');
	}
	const data: FilmRecommendations = await response.json();
	writeCachedFilmRecommendations(filmId, data);
	return data;
};

export type FilmData = {
	film: FilmDetails;
	credits: Credits;
};

export const fetchFilmDetails = async (filmId: string): Promise<FilmDetails> => {
	const response = await fetch(`/api/film/${filmId}`);
	if (!response.ok) {
		throw new Error('Failed to fetch film details');
	}
	return response.json();
};

export const fetchFilmCredits = async (filmId: string): Promise<Credits> => {
	const response = await fetch(`/api/film/${filmId}/credits`);
	if (!response.ok) {
		throw new Error('Failed to fetch film credits');
	}
	return response.json();
};

export const fetchFilmData = async ([, filmId]: [string, string]): Promise<FilmData> => {
	const [film, credits] = await Promise.all([fetchFilmDetails(filmId), fetchFilmCredits(filmId)]);
	return { film, credits };
};

// "Directed by A, B", or null when TMDB lists no director.
export const directedByLine = (credits: Credits): string | null => {
	const names = credits.crew.filter(member => member.job === 'Director').map(member => member.name);
	return names.length > 0 ? `Directed by ${names.join(', ')}` : null;
};

export const fetchWatchProviders = async (
	[, filmId, region]: [string, string, string]
): Promise<WatchProviders | null> => {
	const response = await fetch(`/api/film/${filmId}/watch-providers?region=${region}`);
	if (!response.ok) {
		throw new Error('Failed to fetch watch providers');
	}
	return response.json();
};

export const fetchFilmTone = async ([, filmId]: [string, string]): Promise<{ tone: FilmTone }> => {
	const response = await fetch(`/api/film/${filmId}/tone`);
	if (!response.ok) {
		throw new Error('Failed to fetch film tone');
	}
	return response.json();
};
