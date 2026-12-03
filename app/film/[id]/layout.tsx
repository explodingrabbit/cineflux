'use client';

import { useEffect, type ReactNode } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import useSWR from 'swr';
import { BookmarkSimpleIcon, EyeIcon, StarIcon } from '@phosphor-icons/react';
import styles from './layout.module.css';
import SegmentedTabs from '@/components/SegmentedTabs';
import LoadingIndicator from '@/components/LoadingIndicator';
import FilmLinks from '@/components/FilmLinks';
import Button from '@/components/Button';
import FilmPoster from '@/components/FilmPoster';
import CondensingPosterHeader from '@/components/CondensingPosterHeader';
import WatchStatusControls from '@/components/WatchStatusControls';
import Tag from '@/components/Tag';
import MoodTag from '@/components/MoodTag';
import Synopsis from '@/components/Synopsis';
import { fetchFilmData, fetchWatchProviders, fetchFilmTone, type FilmData } from '@/lib/film-detail-fetchers';
import { buildFilmPath, parseFilmId } from '@/lib/film-routes';
import { usePopstateAwareScrollReset } from '@/lib/hooks/usePopstateAwareScrollReset';
import { useUserRegion } from '@/lib/hooks/useUserRegion';
import type { WatchProviders } from '@/app/api/film/[id]/watch-providers/route';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import {
	flattenWatchProviders,
	formatRuntime,
	isWatchedStatus,
	statusAfterBookmark,
	statusAfterEye,
	type WatchlistEntry,
	type WatchStatus,
} from '@/lib/watchlist';
import { MODE_COLORS } from '@/lib/suggestions/mode-colors';
import { describeFilmTone, type FilmTone } from '@/lib/tone';
import { MOOD_AXIS_ICONS } from '@/lib/tone/icons';

type SuggestionsTab = 'thematic' | 'lineage' | 'people';

const TAB_ROUTE_SEGMENT: Record<SuggestionsTab, 'theme' | 'lineage' | 'people'> = {
	thematic: 'theme',
	lineage: 'lineage',
	people: 'people',
};

// The details load gates the whole page. Tone and watch providers fill in as
// they arrive.
function useFilmDetails(filmId: string) {
	const { data: filmData, error: filmFetchError, isLoading } = useSWR<FilmData>(
		filmId ? ['film-details', filmId] : null,
		fetchFilmData,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	let error: string | null = null;
	if (filmFetchError) {
		error = filmFetchError instanceof Error ? filmFetchError.message : 'An error occurred';
	}

	const { region, loading: regionLoading } = useUserRegion();
	const { data: watchProviders } = useSWR<WatchProviders | null>(
		filmId && !regionLoading ? ['watch-providers', filmId, region] : null,
		fetchWatchProviders,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
		}
	);

	// Tone is the slowest, OpenAI-backed piece, so it's fetched separately and
	// genres, poster and rating paint without waiting on it.
	const { data: toneData } = useSWR<{ tone: FilmTone }>(
		filmId ? ['film-tone', filmId] : null,
		fetchFilmTone,
		{
			revalidateOnFocus: false,
			revalidateOnReconnect: false,
			dedupingInterval: 60000,
		}
	);

	return {
		film: filmData?.film ?? null,
		directors: filmData?.credits.crew.filter(member => member.job === 'Director') ?? [],
		isLoading,
		error,
		region,
		watchProviders,
		tone: toneData?.tone ?? null,
	};
}

// The sidebar body's sticky offset depends on its height and on how far its
// title runs before the content under it, both of which change with the
// film, the synopsis toggle and the window size. Whether the whole sidebar
// fits in the viewport also depends on the global header's height.
function trackSidebarBody(body: HTMLDivElement | null) {
	const spacer = body?.previousElementSibling as HTMLElement | null | undefined;
	const bar = spacer?.previousElementSibling;
	const inner = body?.closest<HTMLElement>(`.${styles.detailColumnInner}`);
	if (!body || !spacer || !bar || !inner) return;
	const root = document.documentElement;
	const remToken = (name: string) =>
		parseFloat(getComputedStyle(root).getPropertyValue(name)) * parseFloat(getComputedStyle(root).fontSize);

	let titleTuck = 0;
	let frame = 0;

	// The title fades out as it slides under the pinned poster bar, which
	// shows the title itself by then. It reaches 0 where the body pins, since
	// part of the title is still below the bar there.
	const fadeTitle = () => {
		frame = 0;
		const title = body.querySelector('h1');
		if (!title) return;
		if (getComputedStyle(bar).position !== 'sticky') {
			title.style.removeProperty('opacity');
			return;
		}
		const fadeDistance = Math.max(1, titleTuck - remToken('--space-3'));
		const under = bar.getBoundingClientRect().bottom - title.getBoundingClientRect().top;
		title.style.opacity = `${1 - Math.min(1, Math.max(0, under / fadeDistance))}`;
	};
	const scheduleFade = () => {
		if (!frame) frame = requestAnimationFrame(fadeTitle);
	};

	const measure = () => {
		const afterTitle = body.querySelector('h1')?.nextElementSibling;
		titleTuck = 0;
		if (afterTitle) {
			titleTuck = afterTitle.getBoundingClientRect().top - body.getBoundingClientRect().top;
		}
		body.style.setProperty('--sidebar-body-height', `${body.offsetHeight}px`);
		body.style.setProperty('--sidebar-body-title-tuck', `${titleTuck}px`);

		const headerHeight = parseFloat(getComputedStyle(root).getPropertyValue('--film-header-height')) || 0;
		const gap = parseFloat(getComputedStyle(inner).rowGap) || 0;
		const height = spacer.offsetHeight + gap + body.offsetHeight;
		inner.toggleAttribute('data-fits', headerHeight + height + remToken('--space-6') <= window.innerHeight);
		scheduleFade();
	};
	const resizeObserver = new ResizeObserver(measure);
	resizeObserver.observe(body);
	resizeObserver.observe(spacer);
	const headerObserver = new MutationObserver(measure);
	headerObserver.observe(root, { attributes: true, attributeFilter: ['style'] });
	window.addEventListener('resize', measure);
	window.addEventListener('scroll', scheduleFade, { passive: true });
	return () => {
		cancelAnimationFrame(frame);
		resizeObserver.disconnect();
		headerObserver.disconnect();
		window.removeEventListener('resize', measure);
		window.removeEventListener('scroll', scheduleFade);
	};
}

// Stands in for the whole page while the film loads or can't be shown.
function FilmPageStatus({ isError = false, children }: { isError?: boolean; children: ReactNode }) {
	return (
		<div className={styles.page}>
			<div className={isError ? styles.error : styles.loading}>{children}</div>
		</div>
	);
}

export default function FilmDetailsLayout({ children }: { children: ReactNode }) {
	const params = useParams();
	const router = useRouter();
	const pathname = usePathname();
	const filmId = parseFilmId(params.id as string);
	const { watchStatus, setWatchStatus } = useSyncedWatchlist();

	let activeTab: SuggestionsTab = 'thematic';
	if (pathname.endsWith('/lineage')) {
		activeTab = 'lineage';
	} else if (pathname.endsWith('/people')) {
		activeTab = 'people';
	}

	const { film, directors, isLoading, error, region, watchProviders, tone } = useFilmDetails(filmId);

	// This page's dynamic segment persists as the same component instance across
	// /film/[id] navigations (only re-rendering with new params). Next's own
	// "scroll new page into view" heuristic isn't reliable here — with the
	// sticky header bar and the sidebar's pinned poster bar both still
	// visible after navigating, it can conclude the top of the "new" page is
	// already in view and skip resetting scroll. Do it ourselves for forward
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

	if (isLoading) {
		return (
			<FilmPageStatus>
				<LoadingIndicator message="Loading film details..." />
			</FilmPageStatus>
		);
	}

	if (error) {
		return (
			<FilmPageStatus isError>
				<p>Error: {error}</p>
			</FilmPageStatus>
		);
	}

	if (!film) {
		return (
			<FilmPageStatus isError>
				<p>Film not found</p>
			</FilmPageStatus>
		);
	}

	const currentFilmId = film.id;
	const year = film.release_date ? new Date(film.release_date).getFullYear() : null;
	const tagline = film.tagline.trim() || null;
	const synopsis = film.overview.trim() || null;
	const status = watchStatus(currentFilmId);
	const isQueued = status === 'toWatch';
	const isWatched = isWatchedStatus(status);

	const buildEntry = (): WatchlistEntry => ({
		filmId: currentFilmId,
		title: film.title,
		year,
		posterPath: film.poster_path,
		addedAt: new Date().toISOString(),
		genres: film.genres.map(genre => genre.name),
		runtime: film.runtime,
		...(tone ? { tone } : {}),
		// Already fetched for this page's own FilmLinks display — reuse it
		// rather than making a second TMDB call. If it hasn't resolved yet
		// (region still loading, or the fetch is still in flight), this is
		// just left off and the watchlist's own background refresh picks it
		// up shortly after, same fail-open convention as tone above.
		...(watchProviders !== undefined ? {
			providers: flattenWatchProviders(watchProviders),
			providersRegion: region,
			providersFetchedAt: new Date().toISOString(),
		} : {}),
	});

	// The poster's own WatchStatusControls and the buttons below share this.
	const changeStatus = (next: WatchStatus | undefined) => setWatchStatus(currentFilmId, next, buildEntry);

	return (
		<div className={styles.page}>
			<div className={styles.content}>
				<div className={styles.detailLayout}>
					<div className={styles.detailColumn}>
						<div className={styles.detailColumnInner}>
							<div className={styles.posterRow}>
								<CondensingPosterHeader
									className={styles.posterHeader}
									title={film.title}
									meta={year}
									renderPoster={({ thumbnail }) => (
										<FilmPoster
											posterPath={film.poster_path}
											alt={film.title}
											width={300}
											height={450}
											posterSize={500}
											dimmed={isWatched}
											className={styles.posterContainer}
											overlay={
												<WatchStatusControls
													status={status}
													variant="full"
													title={film.title}
													onChange={changeStatus}
													badgeOnly={thumbnail}
												/>
											}
										/>
									)}
								/>

								<div ref={trackSidebarBody} className={styles.sidebarBody}>
									<div className={styles.filmInfo}>
										<h1 className={styles.title}>
											{film.title}
											{year && (
												<span className={styles.titleYear}>{year}</span>
											)}
										</h1>

										{directors.length > 0 && (
											<p className={styles.director}>
												Directed by {directors.map(d => d.name).join(', ')}
											</p>
										)}

										{(tagline || synopsis) && (
											<div className={styles.about}>
												<Synopsis key={film.id} lead={tagline} text={synopsis} />
											</div>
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

											{(film.genres.length > 0 || tone) && (
												<div className={styles.tags}>
													{film.genres.length > 0 && (
														<div className={styles.genres}>
															{film.genres.map(genre => (
																<Tag key={genre.id} compactOnMobile>{genre.name}</Tag>
															))}
														</div>
													)}

													{tone && (
														<div className={styles.tone}>
															{describeFilmTone(tone).map(tag => (
																<MoodTag key={tag.label} label={tag.label} icon={MOOD_AXIS_ICONS[tag.axis][tag.pole]} strength={tag.strength} variant="muted" size="md" compactOnMobile />
															))}
														</div>
													)}
												</div>
											)}
										</div>
									</div>

									<div className={styles.watchActions}>
										<Button
											icon={<BookmarkSimpleIcon size={16} weight={isQueued ? 'fill' : 'regular'} aria-hidden="true" />}
											isActive={isQueued}
											fullWidth
											compactOnMobile
											onClick={() => changeStatus(statusAfterBookmark(status))}
										>
											{isQueued ? 'On your watchlist' : 'Add to watchlist'}
										</Button>

										<Button
											icon={<EyeIcon size={16} weight={isWatched ? 'fill' : 'regular'} aria-hidden="true" />}
											isActive={isWatched}
											fullWidth
											compactOnMobile
											onClick={() => changeStatus(statusAfterEye(status))}
										>
											{isWatched ? 'Watched' : 'Mark as watched'}
										</Button>
									</div>

									<FilmLinks
										providers={watchProviders ?? null}
										imdbId={film.imdb_id}
										wikidataId={film.wikidata_id}
										tmdbId={film.id}
									/>
								</div>
							</div>
						</div>
					</div>

					<div className={styles.pathsColumn}>
						<div className={styles.pathsTabsRow}>
							<h3 className={styles.pathsLeadIn}>Suggestions</h3>
							<SegmentedTabs
								value={activeTab}
								onChange={(tab) => router.replace(buildFilmPath(film.id, film.title, TAB_ROUTE_SEGMENT[tab]), { scroll: false })}
								options={[
									{ value: 'thematic', label: 'by theme', activeColor: MODE_COLORS.thematic },
									{ value: 'lineage', label: 'by lineage', activeColor: MODE_COLORS.lineage },
									{ value: 'people', label: 'by people', activeColor: MODE_COLORS.people },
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
