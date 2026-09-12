'use client';

import Link from 'next/link';
import Image from 'next/image';
import { X } from '@phosphor-icons/react';
import styles from './FilmRow.module.css';

type FilmRowProps = {
	href: string;
	posterPath?: string | null;
	title: string;
	year?: string | number | null;
	onClick?: () => void;
	onRemove?: () => void;
	removeLabel?: string;
};

const getThumbUrl = (posterPath?: string | null) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w92${posterPath}`;
};

export default function FilmRow({ href, posterPath, title, year, onClick, onRemove, removeLabel }: FilmRowProps) {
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
			{onRemove && (
				<button
					type="button"
					className={styles.remove}
					aria-label={removeLabel ?? `Remove ${title}`}
					onClick={e => {
						e.preventDefault();
						e.stopPropagation();
						onRemove();
					}}
				>
					<X size={12} weight="bold" aria-hidden="true" />
				</button>
			)}
		</Link>
	);
}
