import Image from 'next/image';
import Link from 'next/link';
import CinefluxLogo from './CinefluxLogo';
import logoStyles from './CinefluxLogo.module.css';
import styles from './Footer.module.css';

export default function Footer() {
	return (
		<footer className={styles.footer}>
			<div className={styles.inner}>
				<div className={styles.topRow}>
					<CinefluxLogo className={`${styles.logo} ${logoStyles.monochrome}`} />
					<nav aria-label="Footer" className={styles.nav}>
						<Link href="/terms" className={styles.navLink}>Terms of Service</Link>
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
					<span className={styles.byline}>
						Designed and built by{' '}
						<a href="https://bencotton.net" target="_blank" rel="noopener noreferrer" className={styles.bylineLink}>Ben Cotton</a>.
					</span>
				</div>
			</div>
		</footer>
	);
}
