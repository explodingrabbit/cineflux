'use client';

import type { ReactNode } from 'react';
import { useParams } from 'next/navigation';
import useSWR from 'swr';
import type { FilmLineageResponse } from '@/app/api/film/[id]/lineage/route';
import PathSection from '@/components/PathSection';
import PathsTabPanel from '@/components/PathsTabPanel';
import { sortSuggestionGroups } from '@/lib/suggestions/types';
import { fetchFilmLineage } from '@/lib/film-detail-fetchers';
import { parseFilmId } from '@/lib/film-routes';

export default function FilmLineagePage() {
	const params = useParams();
	const filmId = parseFilmId(params.id as string);

	// The OpenAI call behind /lineage only fires once this route is actually
	// visited, since that's when this component mounts.
	const { data: lineage, error: lineageFetchError, isLoading: lineageLoading } = useSWR<FilmLineageResponse>(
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

	let seriesSection: ReactNode = null;
	let seriesFilmIds: number[] = [];
	if (lineage?.series) {
		seriesSection = (
			<PathSection
				eyebrow="More from this series"
				title={lineage.series.name}
				films={lineage.series.films}
				isLoading={false}
				category="series"
			/>
		);
		seriesFilmIds = lineage.series.films.map(film => film.id);
	}

	return (
		<PathsTabPanel
			isLoading={lineageLoading}
			error={lineageError}
			groups={lineage?.groups ? sortSuggestionGroups(lineage.groups) : undefined}
			currentFilmId={Number(filmId)}
			loadingMessage="Tracing this film's lineage..."
			leadingSection={seriesSection}
			excludedFilmIds={seriesFilmIds}
		/>
	);
}
