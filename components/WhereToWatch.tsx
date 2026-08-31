'use client';

import { Fragment, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowSquareOut, CaretRight } from '@phosphor-icons/react';
import styles from './WhereToWatch.module.css';
import type { WatchProviders, WatchProvider } from '@/lib/tmdb/film';
import { useScrollLock } from '@/lib/hooks/useScrollLock';

type WhereToWatchProps = {
	providers: WatchProviders | null;
	imdbId: string | null;
	tmdbId: number;
	region: string;
	loading: boolean;
};

const PROVIDER_LOGO_BASE = 'https://image.tmdb.org/t/p/w92';

const sortByPriority = (list?: WatchProvider[]) =>
	[...(list ?? [])].sort((a, b) => a.display_priority - b.display_priority);

// TMDB's JustWatch data terms require linking through their own "watch
// offers" page rather than deep-linking users straight to a provider's
// site, since there's no per-provider URL in the response anyway.
const ProviderTile = ({ provider, watchLink, className }: { provider: WatchProvider; watchLink?: string; className: string }) => {
	const logo = provider.logo_path ? `${PROVIDER_LOGO_BASE}${provider.logo_path}` : null;
	const content = logo ? (
		<Image src={logo} alt={provider.provider_name} width={44} height={44} className={styles.tileLogo} />
	) : (
		<span className={styles.tileLogoFallback}>{provider.provider_name.slice(0, 2)}</span>
	);

	if (!watchLink) {
		return <div className={className} title={provider.provider_name}>{content}</div>;
	}

	return (
		<a href={watchLink} target="_blank" rel="noopener noreferrer" className={className} title={provider.provider_name}>
			{content}
		</a>
	);
};

export default function WhereToWatch({ providers, imdbId, tmdbId, region, loading }: WhereToWatchProps) {
	const sheetRef = useRef<HTMLDialogElement>(null);
	const [isSheetOpen, setIsSheetOpen] = useState(false);
	const captureScrollPosition = useScrollLock(isSheetOpen);

	// Resizing past the desktop breakpoint (see .module.css) sets .mobile's
	// ancestor to display:none, which forces the dialog out of the top layer
	// without firing its `close` event — `.open` stays true and our onClose
	// handler never runs, so the scroll lock never releases. Close it
	// ourselves the moment we cross into desktop territory.
	useEffect(() => {
		const desktopBreakpoint = window.matchMedia('(min-width: 769px)');
		const handleChange = (e: MediaQueryListEvent) => {
			if (e.matches && sheetRef.current?.open) sheetRef.current.close();
		};
		desktopBreakpoint.addEventListener('change', handleChange);
		return () => desktopBreakpoint.removeEventListener('change', handleChange);
	}, []);

	if (loading) return null;

	const dedupeByProvider = (list: WatchProvider[]) =>
		list.filter((p, index) => list.findIndex(other => other.provider_id === p.provider_id) === index);

	// TMDB returns five possible categories; flatrate/rent/buy are the
	// commonly-known ones but `free` (e.g. a public broadcaster) and `ads`
	// (free with ads, e.g. Tubi/Pluto) are just as real and were previously
	// dropped entirely since nothing read them. Grouped into three — the
	// underlying distinction (ads vs fully free; rent vs buy) doesn't change
	// where you'd click, and this same grouping/order/labeling is shared by
	// the desktop tile grid and the mobile sheet below.
	const flatrate = sortByPriority(providers?.flatrate);
	const free = sortByPriority(providers?.free);
	const ads = sortByPriority(providers?.ads);
	const rent = sortByPriority(providers?.rent);
	const buy = sortByPriority(providers?.buy);
	const providerGroups = [
		{ key: 'free-ads', label: 'Free', list: dedupeByProvider([...free, ...ads]) },
		{ key: 'flatrate', label: 'Stream', list: flatrate },
		{ key: 'rent-buy', label: 'Rent or Buy', list: dedupeByProvider([...rent, ...buy]) },
	].filter(group => group.list.length > 0);
	const hasProviders = providerGroups.length > 0;
	const watchLink = providers?.link;

	const tmdbUrl = `https://www.themoviedb.org/movie/${tmdbId}`;
	const imdbUrl = imdbId ? `https://www.imdb.com/title/${imdbId}/` : null;
	const letterboxdUrl = `https://letterboxd.com/tmdb/${tmdbId}/`;

	// The same provider can appear in more than one group (e.g. offered both
	// free and for rent) — fine for the desktop/sheet groups, which are
	// shown separately, but the compact mobile icon row shows one icon per
	// provider regardless of group.
	const allProviders = dedupeByProvider(providerGroups.flatMap(group => group.list));

	// Native <dialog> doesn't light-dismiss on backdrop click by default —
	// close it when a click lands outside the sheet's own box (i.e. on the
	// ::backdrop) rather than inside it.
	const closeOnBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
		const rect = e.currentTarget.getBoundingClientRect();
		const insideSheet =
			e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
		if (!insideSheet) e.currentTarget.close();
	};

	return (
		<div className={styles.container}>
			{/* Desktop: logo-grid layout, grouped by Free/Stream/Rent-or-Buy */}
			<div className={styles.desktop}>
				{hasProviders && (
					<div className={styles.groups}>
						{providerGroups.map(group => (
							<div key={group.key} className={styles.group}>
								<span className={styles.groupLabel}>{group.label}</span>
								<div className={styles.tileRow}>
									{group.list.map(p => (
										<ProviderTile key={`${group.key}-${p.provider_id}`} provider={p} watchLink={watchLink} className={styles.tile} />
									))}
								</div>
							</div>
						))}
						<p className={styles.attribution}>
							Streaming data by{' '}
							<a href={watchLink ?? 'https://www.justwatch.com'} target="_blank" rel="noopener noreferrer">
								JustWatch
							</a>
						</p>
					</div>
				)}

				<div className={styles.links}>
					<a href={tmdbUrl} target="_blank" rel="noopener noreferrer" className={styles.linkPill}>
						TMDB
						<ArrowSquareOut size={11} weight="bold" aria-hidden="true" />
					</a>
					{imdbUrl && (
						<a href={imdbUrl} target="_blank" rel="noopener noreferrer" className={styles.linkPill}>
							IMDb
							<ArrowSquareOut size={11} weight="bold" aria-hidden="true" />
						</a>
					)}
					<a href={letterboxdUrl} target="_blank" rel="noopener noreferrer" className={styles.linkPill}>
						Letterboxd
						<ArrowSquareOut size={11} weight="bold" aria-hidden="true" />
					</a>
				</div>
			</div>

			{/* Mobile: single icon row that opens a bottom sheet with the full list */}
			<div className={styles.mobile}>
				<button
					type="button"
					className={styles.iconRow}
					onClick={() => {
						captureScrollPosition();
						sheetRef.current?.showModal();
						setIsSheetOpen(true);
					}}
				>
					{allProviders.map(p => {
						const logo = p.logo_path ? `${PROVIDER_LOGO_BASE}${p.logo_path}` : null;
						return (
							<span key={p.provider_id} className={styles.iconTile} title={p.provider_name}>
								{logo
									? <Image src={logo} alt="" width={32} height={32} className={styles.iconTileLogo} />
									: <span className={styles.iconTileFallback}>{p.provider_name.slice(0, 2)}</span>}
							</span>
						);
					})}
					{hasProviders && <span className={styles.iconDivider} />}
					<span className={styles.iconTile}>TM</span>
					{imdbUrl && <span className={styles.iconTile}>IM</span>}
					<span className={styles.iconTile}>LB</span>
					<span className={styles.iconRowSpacer} />
					<CaretRight size={18} weight="bold" color="var(--color-muted)" aria-hidden="true" />
				</button>

				<dialog
					ref={sheetRef}
					className={styles.sheet}
					aria-label="Where to watch"
					onClick={closeOnBackdropClick}
					onClose={() => setIsSheetOpen(false)}
				>
					{providerGroups.map(group => (
						<Fragment key={group.key}>
							<span className={styles.sheetSectionLabel}>{group.label}</span>
							{group.list.map(p => (
								<SheetProviderRow key={p.provider_id} provider={p} watchLink={watchLink} />
							))}
						</Fragment>
					))}

					{hasProviders && (
						<p className={styles.attribution}>
							Streaming data by{' '}
							<a href={watchLink ?? 'https://www.justwatch.com'} target="_blank" rel="noopener noreferrer">
								JustWatch
							</a>
						</p>
					)}

					<span className={styles.sheetSectionLabel}>More about this film</span>
					<a href={tmdbUrl} target="_blank" rel="noopener noreferrer" className={styles.sheetLinkRow}>
						<span>TMDB</span>
						<ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
					</a>
					{imdbUrl && (
						<a href={imdbUrl} target="_blank" rel="noopener noreferrer" className={styles.sheetLinkRow}>
							<span>IMDb</span>
							<ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
						</a>
					)}
					<a href={letterboxdUrl} target="_blank" rel="noopener noreferrer" className={styles.sheetLinkRow}>
						<span>Letterboxd</span>
						<ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
					</a>

					<button type="button" className={styles.closeButton} onClick={() => sheetRef.current?.close()}>
						Close
					</button>
				</dialog>
			</div>
		</div>
	);
}

const SheetProviderRow = ({ provider, watchLink }: { provider: WatchProvider; watchLink?: string }) => {
	const logo = provider.logo_path ? `${PROVIDER_LOGO_BASE}${provider.logo_path}` : null;
	const inner = (
		<>
			<span className={styles.sheetRowLogo}>
				{logo
					? <Image src={logo} alt="" width={40} height={40} />
					: <span className={styles.iconTileFallback}>{provider.provider_name.slice(0, 2)}</span>}
			</span>
			<span className={styles.sheetRowName}>{provider.provider_name}</span>
		</>
	);

	if (!watchLink) {
		return <div className={styles.sheetProviderRow}>{inner}</div>;
	}

	return (
		<a href={watchLink} target="_blank" rel="noopener noreferrer" className={styles.sheetProviderRow}>
			{inner}
		</a>
	);
};
