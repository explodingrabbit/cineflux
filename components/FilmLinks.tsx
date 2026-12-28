'use client';

import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import { ArrowSquareOut, CaretRightIcon } from '@phosphor-icons/react';
import Tooltip from './Tooltip';
import styles from './FilmLinks.module.css';
import type { WatchProviders, WatchProvider } from '@/lib/tmdb/film';
import { useHistoryLayer } from '@/lib/hooks/useHistoryLayer';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import { useLightDismissDialog } from '@/lib/hooks/useLightDismissDialog';

type FilmLinksProps = {
	providers: WatchProviders | null;
	imdbId: string | null;
	wikidataId: string | null;
	tmdbId: number;
	// `responsive`: grouped tiles in a wide space, and a row opening a sheet
	// of them in a narrow one. `icons`: one row of small icon links, for a
	// mouse.
	variant?: 'responsive' | 'icons';
};

const NEW_TAB = ' (opens in a new tab)';

const PROVIDER_LOGO_BASE = 'https://image.tmdb.org/t/p/w92';

const sortByPriority = (list?: WatchProvider[]) =>
	[...(list ?? [])].sort((a, b) => a.display_priority - b.display_priority);

const dedupeByProvider = (list: WatchProvider[]) =>
	list.filter((p, index) => list.findIndex(other => other.provider_id === p.provider_id) === index);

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

export default function FilmLinks({ providers, imdbId, wikidataId, tmdbId, variant = 'responsive' }: FilmLinksProps) {
	const sheetRef = useRef<HTMLDialogElement>(null);
	const compactRef = useRef<HTMLDivElement>(null);
	const [isSheetOpen, setIsSheetOpen] = useState(false);
	const captureScrollPosition = useScrollLock(isSheetOpen);
	const closeOnBackdropClick = useLightDismissDialog(sheetRef);
	useHistoryLayer(isSheetOpen, () => sheetRef.current?.close(), true);

	// Hiding the compact row, when a resize gives the links their wider
	// layout, takes the sheet inside it out of the top layer without firing
	// its `close` event, so onClose never runs and the scroll lock never
	// releases. Close it ourselves as soon as the row is hidden.
	useEffect(() => {
		const row = compactRef.current;
		if (!row) return;
		const observer = new ResizeObserver(() => {
			if (row.offsetParent === null && sheetRef.current?.open) sheetRef.current.close();
		});
		observer.observe(row);
		return () => observer.disconnect();
	}, []);

	// TMDB returns five possible categories; flatrate/rent/buy are the
	// commonly-known ones but `free` (e.g. a public broadcaster) and `ads`
	// (free with ads, e.g. Tubi/Pluto) are just as real. Grouped into three — the
	// underlying distinction (ads vs fully free; rent vs buy) doesn't change
	// where you'd click, and this same grouping/order/labeling is shared by
	// the tile grid and the sheet below.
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

	// Wikidata's GoToLinkedPage special page redirects straight to the linked English Wikipedia
	// article for an item, so no separate Wikidata API lookup is needed to resolve the URL.
	const wikipediaUrl = wikidataId ? `https://www.wikidata.org/wiki/Special:GoToLinkedPage/enwiki/${wikidataId}` : null;

	const externalLinks = [
		{ key: 'tmdb', label: 'TMDB', logo: '/logos/tmdb.svg', href: `https://www.themoviedb.org/movie/${tmdbId}` },
		...(imdbId ? [{ key: 'imdb', label: 'IMDb', logo: '/logos/imdb.png', href: `https://www.imdb.com/title/${imdbId}/` }] : []),
		...(wikipediaUrl ? [{ key: 'wikipedia', label: 'Wikipedia', logo: '/logos/wikipedia.svg', href: wikipediaUrl }] : []),
		{ key: 'letterboxd', label: 'Letterboxd', logo: '/logos/letterboxd.png', href: `https://letterboxd.com/tmdb/${tmdbId}/` },
	];

	// The same provider can appear in more than one group (e.g. offered both
	// free and for rent) — fine for the desktop/sheet groups, which are
	// shown separately, but the compact icon row shows one icon per
	// provider regardless of group.
	const allProviders = dedupeByProvider(providerGroups.flatMap(group => group.list));
	// Room for three tiles before the links: two and a count when there are
	// more.
	const rowProviders = allProviders.length > 3 ? allProviders.slice(0, 2) : allProviders;
	const moreProviderCount = allProviders.length - rowProviders.length;

	if (variant === 'icons') {
		const offers = allProviders.map(provider => ({
			provider,
			group: providerGroups.find(group => group.list.includes(provider))?.label ?? '',
		}));
		return (
			<IconLinks
				offers={offers.length > 4 ? offers.slice(0, 3) : offers}
				moreCount={offers.length > 4 ? offers.length - 3 : 0}
				watchLink={watchLink}
				externalLinks={externalLinks}
			/>
		);
	}

	return (
		<div className={styles.container}>
			{/* Logo-grid layout, grouped by Free/Stream/Rent-or-Buy */}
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
					{externalLinks.map(link => (
						<a key={link.key} href={link.href} target="_blank" rel="noopener noreferrer" className={styles.linkPill}>
							{link.label}
							<ArrowSquareOut size={11} weight="bold" aria-hidden="true" />
						</a>
					))}
				</div>
			</div>

			{/* Compact: single icon row that opens a bottom sheet with the full list */}
			<div ref={compactRef} className={styles.mobile}>
				<button
					type="button"
					className={styles.iconRow}
					onClick={() => {
						captureScrollPosition();
						sheetRef.current?.showModal();
						setIsSheetOpen(true);
					}}
				>
					<span className={styles.iconStrip}>
						<span className={styles.iconRowLabel}>Links</span>
						{rowProviders.map(p => {
							const logo = p.logo_path ? `${PROVIDER_LOGO_BASE}${p.logo_path}` : null;
							return (
								<span key={p.provider_id} className={styles.iconTile} title={p.provider_name}>
									{logo
										? <Image src={logo} alt="" width={32} height={32} className={styles.iconTileLogo} />
										: <span className={styles.iconTileFallback}>{p.provider_name.slice(0, 2)}</span>}
								</span>
							);
						})}
						{moreProviderCount > 0 && (
							<span className={`${styles.iconTile} ${styles.iconTileCount}`} aria-hidden="true">+{moreProviderCount}</span>
						)}
						{hasProviders && <span className={styles.iconDivider} />}
						{externalLinks.map(link => (
							<span key={link.key} className={styles.iconTile}>
								<Image src={link.logo} alt={link.label} width={32} height={32} className={styles.iconTileLogo} />
							</span>
						))}
					</span>
					<CaretRightIcon size={18} weight="bold" color="var(--color-ink-500)" aria-hidden="true" className={styles.iconRowCaret} />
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
					{externalLinks.map(link => (
						<a key={link.key} href={link.href} target="_blank" rel="noopener noreferrer" className={styles.sheetLinkRow}>
							<span>{link.label}</span>
							<ArrowSquareOut size={16} weight="bold" aria-hidden="true" />
						</a>
					))}

					<button type="button" className={styles.closeButton} onClick={() => sheetRef.current?.close()}>
						Close
					</button>
				</dialog>
			</div>
		</div>
	);
}

type IconLinksProps = {
	offers: { provider: WatchProvider; group: string }[];
	// Providers left out, reached through the watch page.
	moreCount: number;
	watchLink?: string;
	externalLinks: { key: string; label: string; logo: string; href: string }[];
};

const IconLinks = ({ offers, moreCount, watchLink, externalLinks }: IconLinksProps) => {
	const iconLink = (key: string, href: string, tooltip: string, label: string, content: ReactNode) => (
		<Tooltip key={key} text={tooltip}>
			{() => (
				<a href={href} target="_blank" rel="noopener noreferrer" className={`${styles.iconTile} ${styles.iconLink}`} aria-label={label + NEW_TAB}>
					{content}
				</a>
			)}
		</Tooltip>
	);

	const providerIcons = offers.map(({ provider, group }) => {
		const logo = provider.logo_path ? `${PROVIDER_LOGO_BASE}${provider.logo_path}` : null;
		const content = logo
			? <Image src={logo} alt="" width={32} height={32} className={styles.iconTileLogo} />
			: <span className={styles.iconTileFallback}>{provider.provider_name.slice(0, 2)}</span>;
		if (!watchLink) {
			return <span key={provider.provider_id} className={styles.iconTile} title={`${provider.provider_name} · ${group}`}>{content}</span>;
		}
		return iconLink(String(provider.provider_id), watchLink, `${provider.provider_name} · ${group}`, `${provider.provider_name}, ${group}`, content);
	});

	let more = null;
	if (moreCount > 0 && watchLink) {
		more = iconLink(
			'more',
			watchLink,
			'More ways to watch',
			`${moreCount} more ways to watch`,
			<span className={styles.iconTileCount} aria-hidden="true">+{moreCount}</span>
		);
	}

	return (
		<div className={styles.iconLinks}>
			{providerIcons}
			{more}
			{offers.length > 0 && <span className={styles.iconDivider} />}
			{externalLinks.map(link => iconLink(
				link.key,
				link.href,
				link.label,
				link.label,
				<Image src={link.logo} alt="" width={32} height={32} className={styles.iconTileLogo} />
			))}
		</div>
	);
};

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
