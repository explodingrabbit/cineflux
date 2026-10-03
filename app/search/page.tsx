import FilmSearchPanel from '@/components/FilmSearchPanel';
import WatchlistDiscoverySection from '@/components/WatchlistDiscoverySection';
import styles from './page.module.css';

export default function SearchPage() {
	return (
		<div className={styles.page}>
			<main className={styles.main}>
				<div className={styles.header}>
					<h1 className={styles.title}>Tell us a film you like</h1>
					<p className={styles.subtitle}>We&rsquo;ll suggest other films you might like</p>
				</div>
				<FilmSearchPanel variant="inline" />
				<WatchlistDiscoverySection />
			</main>
		</div>
	);
}
