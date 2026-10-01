'use client';

import { useParams } from 'next/navigation';
import useSWR from 'swr';
import type { FilmPeople } from '@/app/api/film/[id]/people/route';
import PathsTabPanel from '@/components/PathsTabPanel';
import { sortSuggestionGroups } from '@/lib/suggestions/types';
import { fetchFilmPeople } from '@/lib/film-detail-fetchers';
import { parseFilmId } from '@/lib/film-routes';

export default function FilmPeoplePage() {
	const params = useParams();
	const filmId = parseFilmId(params.id as string);

	// The TMDB calls behind /people only fire once this route is actually
	// visited, since that's when this component mounts — same laziness as
	// the Lineage tab.
	const { data: people, error: peopleFetchError, isLoading: peopleLoading } = useSWR<FilmPeople>(
		filmId ? ['film-people', filmId] : null,
		fetchFilmPeople,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);
	const peopleError = peopleFetchError
		? (peopleFetchError instanceof Error ? peopleFetchError.message : 'Unable to load this film\'s key people right now.')
		: null;

	return (
		<PathsTabPanel
			isLoading={peopleLoading}
			error={peopleError}
			groups={people?.groups ? sortSuggestionGroups(people.groups) : undefined}
			currentFilmId={Number(filmId)}
			loadingMessage="Finding the people behind this film..."
			emptyMessage="No other work from this film's key people to show yet."
		/>
	);
}
