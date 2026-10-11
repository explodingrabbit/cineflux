'use client';

import useSWR from 'swr';
import type { PopularFilmsResult } from '@/lib/tmdb/popular';

export type PopularFilm = NonNullable<PopularFilmsResult['results']>[number];

const fetchPopularFilms = async (): Promise<PopularFilmsResult> => {
	const res = await fetch('/api/film/popular');
	if (!res.ok) throw new Error('Failed to fetch popular films');
	return res.json();
};

// TMDB's current popular films (first page, AU region — see
// lib/tmdb/popular). Every caller shares the one SWR key, so the search
// panel's suggestions and the landing page's poster row come from a single
// request. Pass enabled=false to hold off fetching until the films are
// actually wanted.
export function usePopularFilms(enabled: boolean) {
	const { data, error, isLoading } = useSWR(enabled ? 'popular-films' : null, fetchPopularFilms, {
		revalidateOnFocus: false,
		revalidateOnReconnect: false,
	});
	return { films: data?.results ?? [], isLoading, error: error as Error | undefined };
}
