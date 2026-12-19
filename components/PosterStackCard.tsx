import Link from 'next/link';
import FilmPoster from './FilmPoster';
import styles from './PosterStackCard.module.css';

type PosterStackCardProps = {
	href: string;
	title: string;
	detail: string;
	// Up to 4; null shows the poster placeholder. Phones show the first 3.
	posterPaths: (string | null)[];
};

// A whole card that links somewhere, led by a short row of small posters.
export default function PosterStackCard({ href, title, detail, posterPaths }: PosterStackCardProps) {
	return (
		<Link href={href} className={styles.card}>
			{posterPaths.length > 0 && (
				<span className={styles.posters}>
					{posterPaths.map((posterPath, index) => (
						<FilmPoster
							key={index}
							posterPath={posterPath}
							alt=""
							width={44}
							height={66}
							posterSize={92}
							className={styles.poster}
						/>
					))}
				</span>
			)}
			<span className={styles.text}>
				<span className={styles.title}>{title}</span>
				<span className={styles.detail}>{detail}</span>
			</span>
		</Link>
	);
}
