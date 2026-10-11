'use client';

import { useEffect, type ReactNode } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { BookmarkSimple, Check, StarIcon } from '@phosphor-icons/react';
import styles from './layout.module.css';
import SegmentedTabs from '@/components/SegmentedTabs';
import LoadingIndicator from '@/components/LoadingIndicator';
import FilmLinks from '@/components/FilmLinks';
import Button from '@/components/Button';
import FilmPoster from '@/components/FilmPoster';
import WatchStatusToggle from '@/components/WatchStatusToggle';
import Tag from '@/components/Tag';
import MoodTag from '@/components/MoodTag';
import { fetchFilmData, fetchWatchProviders, fetchFilmTone, type FilmData } from '@/lib/film-detail-fetchers';
import { buildFilmPath, parseFilmId } from '@/lib/film-routes';
import { usePopstateAwareScrollReset } from '@/lib/hooks/usePopstateAwareScrollReset';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import type { WatchProviders } from '@/app/api/film/[id]/watch-providers/route';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import { flattenWatchProviders, formatRuntime, type WatchlistEntry } from '@/lib/watchlist';
import { describeFilmTone, type FilmTone } from '@/lib/tone';

type SuggestionsTab = 'thematic' | 'lineage' | 'people';

// Tab value -> its route segment. Explicit map rather than a nested
// ternary, now that there are three tabs rather than two.
const TAB_ROUTE_SEGMENT: Record<SuggestionsTab, 'theme' | 'lineage' | 'people'> = {
	thematic: 'theme',
	lineage: 'lineage',
	people: 'people',
};

export default function FilmDetailsLayout({ children }: { children: ReactNode }) {
	const params = useParams();
	const router = useRouter();
	const pathname = usePathname();
	const filmId = parseFilmId(params.id as string);
	const {
		addToWatchlist,
		removeFromWatchlist,
		isInWatchlist,
		watchStatus,
		markWatched,
		markUnwatched,
		setWatchStatus,
	} = useSyncedWatchlist();

	const activeTab: SuggestionsTab = pathname.endsWith('/lineage')
		? 'lineage'
		: pathname.endsWith('/people')
			? 'people'
			: 'thematic';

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
	const { data: watchProviders } = useSWR<WatchProviders | null>(
		filmId && !regionLoading ? ['watch-providers', filmId, region] : null,
		fetchWatchProviders,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// Independent of the film-details load above (which gates the whole page):
	// tone is the slowest, OpenAI-backed piece, so genres/poster/rating keep
	// painting immediately rather than waiting on it — same reasoning already
	// applied to the lineage tab's own independent loading state.
	const { data: toneData } = useSWR<{ tone: FilmTone }>(
		filmId ? ['film-tone', filmId] : null,
		fetchFilmTone,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);
	const tone = toneData?.tone ?? null;

	// This page's dynamic segment persists as the same component instance across
	// /film/[id] navigations (only re-rendering with new params). Next's own
	// "scroll new page into view" heuristic isn't reliable here — with the
	// sticky FilmHeaderBar and the sticky .detailColumn both still visible
	// after navigating, it can conclude the top of the "new" page is already
	// in view and skip resetting scroll. Do it ourselves for forward
	// navigations, but not for back/forward (popstate), which the browser
	// already restores correctly on its own. Keyed on filmId only (not the
	// tab segment) so switching between /theme and /lineage for the same
	// film doesn't also jump scroll to top.
	usePopstateAwareScrollReset([filmId]);

	useEffect(() => {
		if (!film) return;
		const year = film.release_date ? new Date(film.release_date).getFullYear() : null;
		document.title = year ? `${film.title} (${year})` : film.title;
		// Re-applied on every pathname change too: Next resets document.title to the
		// destination segment's metadata (falling back to the root "Cineflux" title,
		// since /theme and /lineage define none) on each client-side navigation,
		// even when this layout instance itself persists across the tab switch.
	}, [film, pathname]);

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

	// Captured outside JSX below since PathSection's own callback param is
	// also named `film`, shadowing this outer one.
	const currentFilmId = film.id;
	const inWatchlist = isInWatchlist(currentFilmId);
	const status = watchStatus(currentFilmId);
	const isWatched = status === 'watched';

	const buildEntry = (): WatchlistEntry => ({
		filmId: currentFilmId,
		title: film.title,
		year: film.release_date ? new Date(film.release_date).getFullYear() : null,
		posterPath: film.poster_path,
		addedAt: new Date().toISOString(),
		genres: film.genres.map(genre => genre.name),
		runtime: film.runtime,
		...(tone ? { tone } : {}),
		// Already fetched for this page's own FilmLinks display — reuse it
		// rather than making a second TMDB call. If it hasn't resolved yet
		// (region still loading, or the fetch is still in flight), this is
		// just left off and the watchlist's own background refresh (see
		// useWatchlistProviderRefresh in sync.ts) picks it up shortly after,
		// same fail-open convention as tone above.
		...(watchProviders !== undefined ? {
			providers: flattenWatchProviders(watchProviders),
			providersRegion: region,
			providersFetchedAt: new Date().toISOString(),
		} : {}),
	});

	const handleToggleWatchlist = () => {
		if (inWatchlist) {
			removeFromWatchlist(currentFilmId);
			return;
		}
		addToWatchlist(buildEntry());
	};

	const handleToggleWatched = () => {
		if (isWatched) {
			markUnwatched(currentFilmId);
			return;
		}
		markWatched(currentFilmId);
	};

	return (
		<div className={styles.page}>
			<div className={styles.content}>
				<div className={styles.detailLayout}>
					<div className={styles.detailColumn}>
						<div className={styles.detailColumnInner}>
							<div className={styles.posterRow}>
								<FilmPoster
									posterPath={film.poster_path}
									alt={film.title}
									width={300}
									height={450}
									posterSize={500}
									dimmed={isWatched}
									className={styles.posterContainer}
									overlay={
										<WatchStatusToggle
											status={status}
											variant="full"
											title={film.title}
											onChange={next => setWatchStatus(currentFilmId, next, buildEntry)}
											className={styles.statusToggle}
										/>
									}
								/>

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
												<StarIcon weight="fill" aria-hidden="true" />
												{film.vote_average.toFixed(1)}
											</span>
											<span className={styles.ratingCount}>
												({film.vote_count.toLocaleString()})
											</span>
										</div>

										{film.genres && film.genres.length > 0 && (
											<div className={styles.genres}>
												{film.genres.map(genre => (
													<Tag key={genre.id}>{genre.name}</Tag>
												))}
											</div>
										)}

										{tone && (
											<div className={styles.tone}>
												{describeFilmTone(tone).map(tag => (
													<MoodTag key={tag.label} label={tag.label} strength={tag.strength} variant="muted" />
												))}
											</div>
										)}
									</div>
								</div>
							</div>

							<Button
								icon={<BookmarkSimple size={16} weight={inWatchlist ? 'fill' : 'regular'} aria-hidden="true" />}
								isActive={inWatchlist}
								fullWidth
								onClick={handleToggleWatchlist}
							>
								{inWatchlist ? 'On your watchlist' : 'Add to watchlist'}
							</Button>

							{inWatchlist && (
								<Button
									icon={<Check size={16} weight={isWatched ? 'fill' : 'regular'} aria-hidden="true" />}
									isActive={isWatched}
									fullWidth
									onClick={handleToggleWatched}
								>
									{isWatched ? 'Watched' : 'Mark as watched'}
								</Button>
							)}

							<FilmLinks
								providers={watchProviders ?? null}
								imdbId={film.imdb_id}
								wikidataId={film.wikidata_id}
								tmdbId={film.id}
							/>
						</div>
					</div>

					<div className={styles.pathsColumn}>
						<div className={styles.pathsTabsRow}>
							<h3 className={styles.pathsLeadIn}>Suggestions</h3>
							<SegmentedTabs
								value={activeTab}
								onChange={(tab) => router.replace(buildFilmPath(film.id, film.title, TAB_ROUTE_SEGMENT[tab]), { scroll: false })}
								options={[
									{ value: 'thematic', label: 'by theme', activeColor: 'var(--color-mode-theme)' },
									{ value: 'lineage', label: 'by lineage', activeColor: 'var(--color-mode-lineage)' },
									{ value: 'people', label: 'by people', activeColor: 'var(--color-mode-people)' },
								]}
							/>
						</div>

						{children}
					</div>
				</div>
			</div>
		</div>
	);
}
