import Image from 'next/image';
import WatchStatusBadge, { type WatchStatus } from './WatchStatusBadge';
import styles from './FilmPoster.module.css';

type FilmPosterProps = {
	posterPath: string | null | undefined;
	alt: string;
	width: number;
	height: number;
	posterSize: 92 | 154 | 342 | 500;
	status?: WatchStatus;
	className?: string;
};

const getPosterUrl = (posterPath: string | null | undefined, posterSize: number) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w${posterSize}${posterPath}`;
};

export default function FilmPoster({ posterPath, alt, width, height, posterSize, status, className }: FilmPosterProps) {
	return (
		<span className={`${styles.wrapper} ${className ?? ''}`}>
			<Image
				src={getPosterUrl(posterPath, posterSize)}
				alt={alt}
				width={width}
				height={height}
				className={styles.image}
			/>
			{status && <WatchStatusBadge status={status} />}
		</span>
	);
}
