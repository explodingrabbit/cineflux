import { StarIcon } from '@phosphor-icons/react';
import { formatRuntime } from '@/lib/watchlist';
import Tag from './Tag';
import styles from './FilmMetaSummary.module.css';

type FilmMetaSummaryProps = {
	// Null leaves the rating and its vote count out.
	rating: number | null;
	voteCount: number;
	// Minutes. Null leaves the runtime out.
	runtime: number | null;
	genres: string[];
	size?: 'md' | 'sm';
};

// A film's runtime, rating with its vote count, and genres: runtime, rating
// and votes on one row with the genre tags underneath. Renders nothing when
// it has none of them.
export default function FilmMetaSummary({ rating, voteCount, runtime, genres, size = 'md' }: FilmMetaSummaryProps) {
	const isSmall = size === 'sm';
	if (rating === null && runtime === null && genres.length === 0) return null;

	return (
		<div className={`${styles.summary} ${isSmall ? styles.sm : ''}`}>
			{(rating !== null || runtime !== null) && (
				<div className={styles.topRow}>
					{runtime !== null && <span className={styles.runtime}>{formatRuntime(runtime)}</span>}
					{rating !== null && (
						<>
							<span className={styles.ratingValue}>
								<StarIcon weight="fill" aria-hidden="true" />
								{rating.toFixed(1)}
							</span>
							<span className={styles.votes}>({voteCount.toLocaleString()})</span>
						</>
					)}
				</div>
			)}
			{genres.length > 0 && (
				<div className={styles.genres}>
					{genres.map(genre => <Tag key={genre} size={isSmall ? 'sm' : 'md'}>{genre}</Tag>)}
				</div>
			)}
		</div>
	);
}
