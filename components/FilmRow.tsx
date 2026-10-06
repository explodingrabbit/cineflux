'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import {
	isGenreFilterActive,
	isMoodFilterActive,
	matchedGenreLabels,
	matchedMoodTags,
	type GenreFilter,
	type MoodFilter,
	type WatchlistEntry,
	type WatchlistProvider,
} from '@/lib/watchlist';
import FilmPoster from './FilmPoster';
//import ProviderLogo from './ProviderLogo';
import Tag from './Tag';
import MoodTag from './MoodTag';
import type { WatchStatus } from './WatchStatusBadge';
import styles from './FilmRow.module.css';

// Caps the inline icon row so a film available (almost) everywhere doesn't
// crowd out the title on a narrow row — the rest just collapse into the
// "+N" count, same affordance GenreFilterPanel's "+N more" chip uses.
//const MAX_INLINE_PROVIDERS = 5;

export type FilmRowTag = {
	label: string;
	variant?: 'filled' | 'muted';
	// How strongly the film leans on this tag's mood axis (1 or 2 — see
	// matchedMoodTags) — rendered as a half/full circle icon. Omitted
	// entirely for tags with no such notion (e.g. genre).
	strength?: number;
};

// Why a watchlist entry matched the current mood/genre filters, as the tag
// chips FilmRow/FilmGridCard already know how to render — shared so every
// place that lists filtered watchlist entries (the Watchlist dialog, the
// returning-user landing page) builds the same tags the same way.
export const matchedRowTags = (entry: WatchlistEntry, moodFilter: MoodFilter, genreFilter: GenreFilter): FilmRowTag[] => [
	...(isMoodFilterActive(moodFilter)
		? matchedMoodTags(entry, moodFilter).map(({ label, strength }) => ({ label, strength }))
		: []),
	...(isGenreFilterActive(genreFilter)
		? matchedGenreLabels(entry, genreFilter).map(label => ({ label, variant: 'muted' as const }))
		: []),
];

export type FilmRowAction = {
	icon: ReactNode;
	label: string;
	onClick: () => void;
	// Only set this for a real toggle (aria-pressed), not a one-shot action
	// like remove.
	pressed?: boolean;
	// Escape hatch for a caller that needs to manage focus on this specific
	// button (e.g. refocusing it after the row's content changes shape).
	ref?: (el: HTMLButtonElement | null) => void;
};

type FilmRowProps = {
	href: string;
	posterPath?: string | null;
	title: string;
	year?: string | number | null;
	status?: WatchStatus;
	onClick?: () => void;
	actions?: FilmRowAction[];
	tags?: FilmRowTag[];
	// Wraps the first case-insensitive match of this substring in the title
	// with <mark> — e.g. a search box's current query.
	highlightQuery?: string;
	// Generic trailing label rendered before the action buttons — e.g. "Added
	// 3 days ago". Not tied to any one caller's reason for wanting one.
	meta?: string;
	// Where this film can be watched — rendered as a row of small logo icons,
	// same provenance as WatchlistEntry.providers (see lib/watchlist).
	providers?: WatchlistProvider[];
};

function renderTitle(title: string, highlightQuery?: string): ReactNode {
	const needle = highlightQuery?.trim();
	if (!needle) return title;
	const index = title.toLowerCase().indexOf(needle.toLowerCase());
	if (index === -1) return title;
	const end = index + needle.length;
	return (
		<>
			{title.slice(0, index)}
			<mark className={styles.highlight}>{title.slice(index, end)}</mark>
			{title.slice(end)}
		</>
	);
}

export default function FilmRow({ href, posterPath, title, year, status, onClick, actions, tags, highlightQuery, meta, /* providers */ }: FilmRowProps) {
	return (
		<Link href={href} className={styles.row} onClick={onClick}>
			<FilmPoster
				posterPath={posterPath}
				alt={title}
				width={40}
				height={60}
				posterSize={92}
				status={status}
				className={styles.thumbWrap}
			/>
			<span className={styles.titleGroup}>
				<span className={styles.titleRow}>
					<span className={styles.title}>{renderTitle(title, highlightQuery)}</span>
					{year && <span className={styles.year}>{year}</span>}
				</span>
				{tags && tags.length > 0 && (
					<span className={styles.tags}>
						{tags.map(tag => (
							tag.strength === undefined
								? <Tag key={tag.label} variant={tag.variant} size="sm">{tag.label}</Tag>
								: <MoodTag key={tag.label} label={tag.label} strength={tag.strength} variant={tag.variant} />
						))}
					</span>
				)}
				{/* {providers && providers.length > 0 && (
					<span className={styles.providers}>
						{providers.slice(0, MAX_INLINE_PROVIDERS).map(provider => (
							<span key={provider.id} className={styles.providerIcon} title={provider.name}>
								<ProviderLogo name={provider.name} logoPath={provider.logoPath} size={16} className={styles.providerIconLogo} />
							</span>
						))}
						{providers.length > MAX_INLINE_PROVIDERS && (
							<span className={styles.providerOverflow}>+{providers.length - MAX_INLINE_PROVIDERS}</span>
						)}
					</span>
				)} */}
			</span>
			{meta && <span className={styles.meta}>{meta}</span>}
			{actions?.map((action, index) => (
				<button
					key={index}
					ref={action.ref}
					type="button"
					className={styles.actionButton}
					aria-label={action.label}
					aria-pressed={action.pressed}
					onClick={e => {
						e.preventDefault();
						e.stopPropagation();
						action.onClick();
					}}
				>
					{action.icon}
				</button>
			))}
		</Link>
	);
}
