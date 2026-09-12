'use client';

import { useParams } from 'next/navigation';
import useSWR from 'swr';
import styles from '../page.module.css';
import type { FilmSuggestions } from '@/app/api/film/[id]/paths/route';
import PathSection from '@/components/PathSection';
import { sortSuggestionGroups } from '@/lib/suggestions/types';
import LoadingIndicator from '@/components/LoadingIndicator';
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
		<>
			{pathsLoading && (
				<div className={styles.pathsLoading}>
					<LoadingIndicator message="Finding the perfect film suggestions..." />
				</div>
			)}

			{!pathsLoading && pathsError && (
				<div className={styles.pathsStatus}>
					<p className={styles.pathsError}>{pathsError}</p>
				</div>
			)}

			{!pathsLoading && !pathsError && paths && paths.groups && paths.groups.length > 0 && (
				<div className={styles.pathsContainer}>
					{sortSuggestionGroups(paths.groups).map((group, index) => (
						<PathSection key={index} path={group} currentFilmId={Number(filmId)} />
					))}
				</div>
			)}
		</>
	);
}
