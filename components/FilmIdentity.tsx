import styles from './FilmIdentity.module.css';

type FilmIdentityProps = {
	// Absent leaves out the heading and the year, keeping just the lines below.
	title?: string | null;
	// Shown beside the title. Absent or empty leaves it out.
	year?: number | string | null;
	// A line under the title, such as who directed the film.
	credit?: string | null;
	tagline?: string | null;
	headingAs?: 'h1' | 'h4';
	size?: 'md' | 'sm';
};

// A film's title with its year, then an optional credit line and tagline.
// Renders nothing when it has none of them.
export default function FilmIdentity({
	title,
	year,
	credit,
	tagline,
	headingAs: Heading = 'h1',
	size = 'md',
}: FilmIdentityProps) {
	if (!title && !credit && !tagline) return null;

	return (
		<div className={`${styles.identity} ${size === 'sm' ? styles.sm : ''}`}>
			{title && (
				<Heading className={styles.title}>
					{title}
					{year ? <span className={styles.year}>{year}</span> : null}
				</Heading>
			)}
			{credit && <p className={styles.credit}>{credit}</p>}
			{tagline && <p className={styles.tagline}>{tagline}</p>}
		</div>
	);
}
