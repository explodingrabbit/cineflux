import { StarIcon } from '@phosphor-icons/react';
import { formatRuntime } from '@/lib/watchlist';
import Tag from './Tag';
import styles from './FilmMetaSummary.module.css';

type FilmMetaSummaryProps = {
	// Null leaves the rating out.
	rating: number | null;
	voteCount: number;
	// Minutes. Null leaves the runtime out.
	runtime: number | null;
	genres: string[];
};

const voteCountFormat = new Intl.NumberFormat('en-AU', { notation: 'compact', maximumFractionDigits: 1 });

const formatVotes = (count: number) => `${voteCountFormat.format(count)} ${count === 1 ? 'vote' : 'votes'}`;

// A film's rating and vote count, runtime and genres: rating on the left of
// the top row and runtime on the right, with the genre tags underneath.
export default function FilmMetaSummary({ rating, voteCount, runtime, genres }: FilmMetaSummaryProps) {
	return (
		<div className={styles.summary}>
			{(rating !== null || runtime !== null) && (
				<div className={styles.topRow}>
					{rating !== null && (
						<span className={styles.rating}>
							<StarIcon size={16} weight="fill" className={styles.star} aria-hidden="true" />
							<span className={styles.ratingValue}>{rating.toFixed(1)}</span>
							<span className={styles.votes}>{formatVotes(voteCount)}</span>
						</span>
					)}
					{runtime !== null && <span className={styles.runtime}>{formatRuntime(runtime)}</span>}
				</div>
			)}
			{genres.length > 0 && (
				<div className={styles.genres}>
					{genres.map(genre => <Tag key={genre} size="sm">{genre}</Tag>)}
				</div>
			)}
		</div>
	);
}
