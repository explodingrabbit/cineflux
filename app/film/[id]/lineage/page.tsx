'use client';

import { useParams } from 'next/navigation';
import useSWR from 'swr';
import styles from '../page.module.css';
import type { FilmLineage } from '@/app/api/film/[id]/lineage/route';
import PathSection from '@/components/PathSection';
import { getDisplayKind } from '@/lib/suggestions/types';
import LoadingIndicator from '@/components/LoadingIndicator';
import { fetchFilmLineage } from '@/lib/film-detail-fetchers';
import { parseFilmId } from '@/lib/film-routes';

export default function FilmLineagePage() {
	const params = useParams();
	const filmId = parseFilmId(params.id as string);

	// The OpenAI call behind /lineage only fires once this route is actually
	// visited, since that's when this component mounts.
	const { data: lineage, error: lineageFetchError, isLoading: lineageLoading } = useSWR<FilmLineage>(
		filmId ? ['film-lineage', filmId] : null,
		fetchFilmLineage,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);
	const lineageError = lineageFetchError
		? (lineageFetchError instanceof Error ? lineageFetchError.message : 'Unable to load film lineage right now.')
		: null;

	return (
		<>
			{lineageLoading && (
				<div className={styles.pathsLoading}>
					<LoadingIndicator message="Tracing this film's lineage..." />
				</div>
			)}

			{!lineageLoading && lineageError && (
				<div className={styles.pathsStatus}>
					<p className={styles.pathsError}>{lineageError}</p>
				</div>
			)}

			{!lineageLoading && !lineageError && lineage && lineage.groups && lineage.groups.length > 0 && (
				<div className={styles.pathsContainer}>
					{lineage.groups.map((group) => (
						<PathSection key={getDisplayKind(group)} path={group} currentFilmId={Number(filmId)} />
					))}
				</div>
			)}
		</>
	);
}
