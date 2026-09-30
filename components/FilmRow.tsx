'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { CircleHalfIcon, CircleIcon } from '@phosphor-icons/react';
import FilmPoster from './FilmPoster';
import Tag from './Tag';
import type { WatchStatus } from './WatchStatusBadge';
import styles from './FilmRow.module.css';

export type FilmRowTag = {
	label: string;
	variant?: 'filled' | 'muted';
	// How strongly the film leans on this tag's mood axis (1 or 2 — see
	// matchedMoodTags) — rendered as a half/full circle icon. Omitted
	// entirely for tags with no such notion (e.g. genre).
	strength?: number;
};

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

export default function FilmRow({ href, posterPath, title, year, status, onClick, actions, tags, highlightQuery, meta }: FilmRowProps) {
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
							<Tag
								key={tag.label}
								variant={tag.variant}
								size="sm"
								icon={tag.strength === undefined ? undefined : tag.strength >= 2
									? <CircleIcon size={10} weight="fill" aria-hidden="true" />
									: <CircleHalfIcon size={10} weight="fill" aria-hidden="true" />}
							>
								{tag.label}
							</Tag>
						))}
					</span>
				)}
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
