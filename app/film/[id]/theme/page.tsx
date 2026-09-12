'use client';

import { useParams } from 'next/navigation';
import useSWR from 'swr';
import type { FilmSuggestions } from '@/app/api/film/[id]/paths/route';
import PathsTabPanel from '@/components/PathsTabPanel';
import { sortSuggestionGroups } from '@/lib/suggestions/types';
import { fetchFilmPaths } from '@/lib/film-detail-fetchers';
import { parseFilmId } from '@/lib/film-routes';

export default function FilmThemePage() {
	const params = useParams();
	const filmId = parseFilmId(params.id as string);

	const { data: paths, error: pathsFetchError, isLoading: pathsLoading } = useSWR<FilmSuggestions>(
		filmId ? ['film-paths', filmId] : null,
		fetchFilmPaths,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);
	const pathsError = pathsFetchError
		? (pathsFetchError instanceof Error ? pathsFetchError.message : 'Unable to load similar films right now.')
		: null;

	return (
		<PathsTabPanel
			isLoading={pathsLoading}
			error={pathsError}
			groups={paths?.groups ? sortSuggestionGroups(paths.groups) : undefined}
			currentFilmId={Number(filmId)}
			loadingMessage="Finding the perfect film suggestions..."
		/>
	);
}
