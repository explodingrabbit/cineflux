import FilmSearchPanel from '@/components/FilmSearchPanel';
import styles from './page.module.css';

export default function SearchPage() {
	return (
		<div className={styles.page}>
			<main className={styles.main}>
				<div className={styles.header}>
					<h1 className={styles.title}>Search Films</h1>
					<p className={styles.subtitle}>Discover your next favorite movie</p>
				</div>
				<FilmSearchPanel variant="inline" />
			</main>
		</div>
	);
}
