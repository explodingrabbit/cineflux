'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowSquareOut, CaretRight } from '@phosphor-icons/react';
import styles from './WhereToWatch.module.css';
import type { WatchProviders, WatchProvider } from '@/lib/tmdb/film';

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
	const scrollYRef = useRef(0);
	const [isSheetOpen, setIsSheetOpen] = useState(false);

	// Lock background scroll while the sheet is open — same technique
	// FilmHeaderBar uses for the search panel. Plain `overflow: hidden` snaps
	// scroll to 0, so pin body to `position: fixed` at the current offset
	// instead and restore it on close.
	useEffect(() => {
		if (!isSheetOpen) return;
		const scrollY = scrollYRef.current;
		document.documentElement.style.overflow = 'hidden';
		document.body.style.position = 'fixed';
		document.body.style.top = `-${scrollY}px`;
		document.body.style.left = '0';
		document.body.style.right = '0';

		return () => {
			document.documentElement.style.overflow = '';
			document.body.style.position = '';
			document.body.style.top = '';
			document.body.style.left = '';
			document.body.style.right = '';
			window.scrollTo(0, scrollY);
		};
	}, [isSheetOpen]);

	if (loading) return null;

	const flatrate = sortByPriority(providers?.flatrate);
	const rent = sortByPriority(providers?.rent);
	const buy = sortByPriority(providers?.buy);
	const hasProviders = flatrate.length > 0 || rent.length > 0 || buy.length > 0;
	const watchLink = providers?.link;

	const imdbUrl = imdbId ? `https://www.imdb.com/title/${imdbId}/` : null;
	const letterboxdUrl = `https://letterboxd.com/tmdb/${tmdbId}/`;

	// The same provider can appear under multiple categories (e.g. rent + buy) —
	// fine for the desktop/sheet groups, which are shown separately, but the
	// compact mobile row shows one icon per provider regardless of category.
	const allProviders = [...flatrate, ...rent, ...buy].filter(
		(p, index, list) => list.findIndex(other => other.provider_id === p.provider_id) === index
	);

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
			{/* Desktop: logo-grid layout, grouped by Stream/Rent/Buy */}
			<div className={styles.desktop}>
				{hasProviders && (
					<div className={styles.groups}>
						{flatrate.length > 0 && (
							<div className={styles.group}>
								<span className={styles.groupLabel}>Stream</span>
								<div className={styles.tileRow}>
									{flatrate.map(p => (
										<ProviderTile key={`flatrate-${p.provider_id}`} provider={p} watchLink={watchLink} className={styles.tile} />
									))}
								</div>
							</div>
						)}
						{rent.length > 0 && (
							<div className={styles.group}>
								<span className={styles.groupLabel}>Rent</span>
								<div className={styles.tileRow}>
									{rent.map(p => (
										<ProviderTile key={`rent-${p.provider_id}`} provider={p} watchLink={watchLink} className={styles.tile} />
									))}
								</div>
							</div>
						)}
						{buy.length > 0 && (
							<div className={styles.group}>
								<span className={styles.groupLabel}>Buy</span>
								<div className={styles.tileRow}>
									{buy.map(p => (
										<ProviderTile key={`buy-${p.provider_id}`} provider={p} watchLink={watchLink} className={styles.tile} />
									))}
								</div>
							</div>
						)}
						<p className={styles.attribution}>
							Streaming data by{' '}
							<a href={watchLink ?? 'https://www.justwatch.com'} target="_blank" rel="noopener noreferrer">
								JustWatch
							</a>
						</p>
					</div>
				)}

				<div className={styles.links}>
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
						scrollYRef.current = window.scrollY;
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
					{hasProviders && (imdbUrl || letterboxdUrl) && <span className={styles.iconDivider} />}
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
					<div className={styles.sheetHandle} />
					<div className={styles.sheetHeader}>
						<span className={styles.groupLabel}>Where to watch</span>
						<span className={styles.sheetRegion}>{region}</span>
					</div>

					{flatrate.map(p => (
						<SheetProviderRow key={`flatrate-${p.provider_id}`} provider={p} watchLink={watchLink} badge="SUB" />
					))}
					{rent.map(p => (
						<SheetProviderRow key={`rent-${p.provider_id}`} provider={p} watchLink={watchLink} />
					))}
					{buy.map(p => (
						<SheetProviderRow key={`buy-${p.provider_id}`} provider={p} watchLink={watchLink} />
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

const SheetProviderRow = ({ provider, watchLink, badge }: { provider: WatchProvider; watchLink?: string; badge?: string }) => {
	const logo = provider.logo_path ? `${PROVIDER_LOGO_BASE}${provider.logo_path}` : null;
	const inner = (
		<>
			<span className={styles.sheetRowLogo}>
				{logo
					? <Image src={logo} alt="" width={40} height={40} />
					: <span className={styles.iconTileFallback}>{provider.provider_name.slice(0, 2)}</span>}
			</span>
			<span className={styles.sheetRowName}>{provider.provider_name}</span>
			{badge && <span className={styles.sheetRowBadge}>{badge}</span>}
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
