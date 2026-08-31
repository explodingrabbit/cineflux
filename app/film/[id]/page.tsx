'use client';

import { useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import useSWR from 'swr';
import Image from 'next/image';
import { X } from '@phosphor-icons/react';
import styles from './page.module.css';
import type {
	FilmPaths
} from '@/app/api/film/[id]/paths/route';
import PathSection from '@/components/PathSection';
import LoadingIndicator from '@/components/LoadingIndicator';
import WhereToWatch from '@/components/WhereToWatch';
import { fetchFilmPaths, fetchFilmData, fetchWatchProviders, type FilmData } from '@/lib/film-detail-fetchers';
import { useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import type { WatchProviders } from '@/app/api/film/[id]/watch-providers/route';

export default function FilmDetailsPage() {
	const params = useParams();
	const router = useRouter();
	const filmId = params.id as string;
	const { removeEntry } = useFilmHistory();

	const { data: paths, error: pathsFetchError, isLoading: pathsLoading } = useSWR<FilmPaths>(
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

	const { data: filmData, error: filmFetchError, isLoading: loading } = useSWR<FilmData>(
		filmId ? ['film-details', filmId] : null,
		fetchFilmData,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);
	const film = filmData?.film ?? null;
	const directors = filmData?.credits.crew.filter(member => member.job === 'Director') ?? [];
	const error = filmFetchError
		? (filmFetchError instanceof Error ? filmFetchError.message : 'An error occurred')
		: null;

	const { region, loading: regionLoading } = useUserRegion();
	const { data: watchProviders, isLoading: watchProvidersLoading } = useSWR<WatchProviders | null>(
		filmId && !regionLoading ? ['watch-providers', filmId, region] : null,
		fetchWatchProviders,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// This page's dynamic segment persists as the same component instance across
	// /film/[id] navigations (only re-rendering with new params). Next's own
	// "scroll new page into view" heuristic isn't reliable here — with the
	// sticky FilmHeaderBar and the sticky .detailColumn both still visible
	// after navigating, it can conclude the top of the "new" page is already
	// in view and skip resetting scroll. Do it ourselves for forward
	// navigations, but not for back/forward (popstate), which the browser
	// already restores correctly on its own.
	const isPopNavigation = useRef(false);

	useEffect(() => {
		const onPopState = () => {
			isPopNavigation.current = true;
		};
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	}, []);

	useEffect(() => {
		if (isPopNavigation.current) {
			isPopNavigation.current = false;
			return;
		}
		window.scrollTo(0, 0);
	}, [filmId]);

	useEffect(() => {
		if (!film) return;
		const year = film.release_date ? new Date(film.release_date).getFullYear() : null;
		document.title = year ? `${film.title} (${year})` : film.title;
	}, [film]);

	const getPosterUrl = (posterPath: string | null) => {
		if (!posterPath) return '/placeholder-movie.svg';
		return `https://image.tmdb.org/t/p/w500${posterPath}`;
	};

	const formatRuntime = (minutes: number) => {
		const hours = Math.floor(minutes / 60);
		const mins = minutes % 60;
		return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
	};

	if (loading) {
		return (
			<div className={styles.page}>
				<div className={styles.loading}>
					<LoadingIndicator message="Loading film details..." />
				</div>
			</div>
		);
	}

	if (error) {
		return (
			<div className={styles.page}>
				<div className={styles.error}>
					<p>Error: {error}</p>
				</div>
			</div>
		);
	}

	if (!film) {
		return (
			<div className={styles.page}>
				<div className={styles.error}>
					<p>Film not found</p>
				</div>
			</div>
		);
	}

	// Captured outside the paths.map below since its own callback param is
	// also named `film`, shadowing this outer one.
	const currentFilmId = film.id;

	const handleForget = () => {
		const adjacent = removeEntry(currentFilmId);
		router.push(adjacent ? `/film/${adjacent.id}` : '/search');
	};

	return (
		<div className={styles.page}>
			<div className={styles.content}>
				<div className={styles.detailLayout}>
					<div className={styles.detailColumn}>
						<div className={styles.detailColumnInner}>
							<div className={styles.posterRow}>
								<div className={styles.posterContainer}>
									<Image
										src={getPosterUrl(film.poster_path)}
										alt={film.title}
										width={300}
										height={450}
										className={styles.poster}
									/>
								</div>

								<div className={styles.filmInfo}>
									<h1 className={styles.title}>
										{film.title}
										{film.release_date && (
											<span className={styles.titleYear}>
												{new Date(film.release_date).getFullYear()}
											</span>
										)}
									</h1>

									{directors.length > 0 && (
										<p className={styles.director}>
											Directed by {directors.map(d => d.name).join(', ')}
										</p>
									)}

									{film.tagline && (
										<p className={styles.tagline}>{film.tagline}</p>
									)}

									<div className={styles.metaInfo}>
										<div className={styles.rating}>
											{film.runtime > 0 && (
												<span className={styles.runtime}>
													{formatRuntime(film.runtime)}
												</span>
											)}
											<span className={styles.ratingValue}>
												{film.vote_average.toFixed(1)}
											</span>
											<span className={styles.ratingCount}>
												({film.vote_count.toLocaleString()})
											</span>
										</div>

										{film.genres && film.genres.length > 0 && (
											<div className={styles.genres}>
												{film.genres.map(genre => (
													<span key={genre.id} className={styles.genre}>
														{genre.name}
													</span>
												))}
											</div>
										)}
									</div>
								</div>
							</div>

							<button
								type="button"
								className={styles.forgetButton}
								onClick={handleForget}
							>
								<X size={16} weight="bold" aria-hidden="true" />
								Forget this film
							</button>

							<WhereToWatch
								providers={watchProviders ?? null}
								imdbId={film.imdb_id}
								tmdbId={film.id}
								region={region}
								loading={watchProvidersLoading || regionLoading}
							/>
						</div>
					</div>

					<div className={styles.pathsColumn}>
						{pathsLoading && (
							<div className={styles.pathsLoading}>
								<LoadingIndicator message="Finding the perfect film paths..." />
							</div>
						)}

						{!pathsLoading && pathsError && (
							<div className={styles.pathsStatus}>
								<p className={styles.pathsError}>{pathsError}</p>
							</div>
						)}

						{!pathsLoading && !pathsError && paths && paths.roadmap && paths.roadmap.paths && paths.roadmap.paths.length > 0 && (
							<div className={styles.pathsContainer}>
								{paths.roadmap.paths.map((path, index) => (
									<PathSection key={index} path={path} currentFilmId={currentFilmId} />
								))}
							</div>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}
