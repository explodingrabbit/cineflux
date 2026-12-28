'use client';

import type { ReactNode } from 'react';
import { useParams, usePathname, useRouter } from 'next/navigation';
import styles from './layout.module.css';
import SegmentedTabs from '@/components/SegmentedTabs';
import LoadingIndicator from '@/components/LoadingIndicator';
import FilmDetails from '@/components/FilmDetails';
import FilmPoster from '@/components/FilmPoster';
import ShareFilmButton from '@/components/ShareFilmButton';
import CondensingPosterHeader from '@/components/CondensingPosterHeader';
import WatchStatusControls from '@/components/WatchStatusControls';
import { buildFilmPath, parseFilmId } from '@/lib/film-routes';
import { buildWatchlistEntry, releaseYear, useFilmDetails } from '@/lib/hooks/useFilmDetails';
import { usePopstateAwareScrollReset } from '@/lib/hooks/usePopstateAwareScrollReset';
import { useSyncedWatchlist } from '@/lib/watchlist/sync';
import { isWatchedStatus, type WatchStatus } from '@/lib/watchlist';
import { MODE_COLORS } from '@/lib/suggestions/mode-colors';

type SuggestionsTab = 'thematic' | 'lineage' | 'people';

const TAB_ROUTE_SEGMENT: Record<SuggestionsTab, 'theme' | 'lineage' | 'people'> = {
	thematic: 'theme',
	lineage: 'lineage',
	people: 'people',
};

// The sidebar body's sticky offset depends on its height and on how far its
// title runs before the content under it, both of which change with the
// film, the synopsis toggle and the window size. Whether the whole sidebar
// fits in the viewport also depends on the global header's height.
function trackSidebarBody(body: HTMLDivElement | null) {
	const poster = body?.previousElementSibling;
	const bar = poster?.firstElementChild;
	const spacer = poster?.lastElementChild as HTMLElement | null | undefined;
	const inner = body?.closest<HTMLElement>(`.${styles.detailColumnInner}`);
	if (!body || !spacer || !bar || !inner) return;
	const root = document.documentElement;
	const remToken = (name: string) =>
		parseFloat(getComputedStyle(root).getPropertyValue(name)) * parseFloat(getComputedStyle(root).fontSize);

	let titleTuck = 0;
	let frame = 0;
	// The heading and whatever sits at its end, such as Share.
	const titleRow = () => body.querySelector('h1')?.parentElement;

	// The title fades out as it slides under the pinned poster bar, which
	// shows the title itself by then. It reaches 0 where the body pins, since
	// part of the title is still below the bar there, and a button that has
	// faded out mustn't take clicks there.
	const fadeTitle = () => {
		frame = 0;
		const title = titleRow();
		if (!title) return;
		if (getComputedStyle(bar).position !== 'sticky') {
			title.style.removeProperty('opacity');
			title.style.removeProperty('pointer-events');
			return;
		}
		const fadeDistance = Math.max(1, titleTuck - remToken('--space-3'));
		const under = bar.getBoundingClientRect().bottom - title.getBoundingClientRect().top;
		const opacity = 1 - Math.min(1, Math.max(0, under / fadeDistance));
		title.style.opacity = `${opacity}`;
		if (opacity === 0) title.style.pointerEvents = 'none';
		else title.style.removeProperty('pointer-events');
	};
	const scheduleFade = () => {
		if (!frame) frame = requestAnimationFrame(fadeTitle);
	};

	const measure = () => {
		const afterTitle = titleRow()?.nextElementSibling;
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

	const year = releaseYear(film.release_date);
	const status = watchStatus(film.id);

	// The poster's own WatchStatusControls and the buttons below share this.
	const changeStatus = (next: WatchStatus | undefined) =>
		setWatchStatus(film.id, next, () => buildWatchlistEntry(film, tone, watchProviders, region));

	return (
		<div className={styles.page}>
			<div className={styles.content}>
				<div className={styles.detailLayout}>
					<div className={styles.detailColumn}>
						<FilmDetails
							className={styles.detailColumnInner}
							contentClassName={styles.posterRow}
							bodyClassName={styles.sidebarBody}
							bodyRef={trackSidebarBody}
							title={film.title}
							year={year}
							details={film}
							directors={directors.map(director => director.name)}
							tone={tone}
							watchProviders={watchProviders}
							status={status}
							onStatusChange={changeStatus}
							titleAside={<ShareFilmButton filmId={film.id} title={film.title} variant="bordered" />}
							poster={
								<CondensingPosterHeader
									title={film.title}
									meta={year}
									renderPoster={({ thumbnail }) => (
										<FilmPoster
											posterPath={film.poster_path}
											alt={film.title}
											width={300}
											height={450}
											posterSize={500}
											dimmed={isWatchedStatus(status)}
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
							}
						/>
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
