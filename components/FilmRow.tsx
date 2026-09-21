'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import styles from './FilmRow.module.css';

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
	onClick?: () => void;
	actions?: FilmRowAction[];
};

const getThumbUrl = (posterPath?: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w92${posterPath}`;
};

export default function FilmRow({ href, posterPath, title, year, onClick, actions }: FilmRowProps) {
	return (
		<Link href={href} className={styles.row} onClick={onClick}>
			<Image
				src={getThumbUrl(posterPath)}
				alt={title}
				width={40}
				height={60}
				className={styles.thumb}
			/>
			<span className={styles.titleGroup}>
				<span className={styles.title}>{title}</span>
				{year && <span className={styles.year}>{year}</span>}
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
