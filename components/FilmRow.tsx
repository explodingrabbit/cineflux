'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import FilmPoster from './FilmPoster';
import Tag from './Tag';
import type { WatchStatus } from './WatchStatusBadge';
import styles from './FilmRow.module.css';

export type FilmRowTag = {
	label: string;
	variant?: 'filled' | 'muted';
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
};

export default function FilmRow({ href, posterPath, title, year, status, onClick, actions, tags }: FilmRowProps) {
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
					<span className={styles.title}>{title}</span>
					{year && <span className={styles.year}>{year}</span>}
				</span>
				{tags && tags.length > 0 && (
					<span className={styles.tags}>
						{tags.map(tag => (
							<Tag key={tag.label} variant={tag.variant} size="sm">{tag.label}</Tag>
						))}
					</span>
				)}
			</span>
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
