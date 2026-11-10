import styles from './FilmIdentity.module.css';

type FilmIdentityProps = {
	title: string;
	// Shown beside the title. Absent or empty leaves it out.
	year?: number | string | null;
	// A line under the title, such as who directed the film.
	credit?: string | null;
	tagline?: string | null;
	headingAs?: 'h1' | 'h4';
};

// A film's title with its year, then an optional credit line and tagline.
export default function FilmIdentity({ title, year, credit, tagline, headingAs: Heading = 'h1' }: FilmIdentityProps) {
	return (
		<div className={styles.identity}>
			<Heading className={styles.title}>
				{title}
				{year ? <span className={styles.year}>{year}</span> : null}
			</Heading>
			{credit && <p className={styles.credit}>{credit}</p>}
			{tagline && <p className={styles.tagline}>{tagline}</p>}
		</div>
	);
}
