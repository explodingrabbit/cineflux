import Image from 'next/image';
import Link from 'next/link';
import styles from './Footer.module.css';

// The site-wide footer, rendered once by the root layout under every page.
export default function Footer() {
	return (
		<footer className={styles.footer}>
			<div className={styles.inner}>
				<div className={styles.topRow}>
					<span className={styles.wordmark}>Cineflux</span>
					<nav aria-label="Footer" className={styles.nav}>
						<Link href="/terms" className={styles.navLink}>Terms of Use</Link>
						<Link href="/privacy" className={styles.navLink}>Privacy Policy</Link>
					</nav>
				</div>
				<div className={styles.credits}>
					<div className={styles.tmdb}>
						{/* The sentence beside it already names TMDB. */}
						<Image src="/logos/tmdb.svg" alt="" width={39} height={28} className={styles.tmdbLogo} />
						<span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
					</div>
					<span>Where-to-watch data provided by JustWatch.</span>
					<span className={styles.byline}>Designed and built by Ben Cotton.</span>
				</div>
			</div>
		</footer>
	);
}
