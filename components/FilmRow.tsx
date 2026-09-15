import Link from 'next/link';
import Image from 'next/image';
import { buildFilmPath } from '@/lib/film-routes';
import styles from './FilmRow.module.css';

const getThumbUrl = (posterPath: string | null | undefined) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w92${posterPath}`;
};

type FilmRowProps = {
	id: number;
	title: string;
	posterPath: string | null | undefined;
	releaseDate: string | null | undefined;
	onNavigate: () => void;
};

export default function FilmRow({ id, title, posterPath, releaseDate, onNavigate }: FilmRowProps) {
	return (
		<li>
			<Link href={buildFilmPath(id, title)} className={styles.resultItem} onClick={onNavigate}>
				<Image
					src={getThumbUrl(posterPath)}
					alt={title}
					width={40}
					height={60}
					className={styles.resultThumb}
				/>
				<span className={styles.resultTitleGroup}>
					<span className={styles.resultTitle}>{title}</span>
					<span className={styles.resultYear}>{releaseDate?.slice(0, 4)}</span>
				</span>
			</Link>
		</li>
	);
}
