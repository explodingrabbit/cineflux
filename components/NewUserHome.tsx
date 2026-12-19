import FilmSearchPanel from './FilmSearchPanel';
import HowItWorks from './HowItWorks';
import PageHeading from './PageHeading';
import PopularFilmsRow from './PopularFilmsRow';
import SharedHistorySection from './SharedHistorySection';
import styles from './NewUserHome.module.css';

// The landing page for a first-time visitor — someone with nothing on
// their watchlist yet.
export default function NewUserHome() {
	return (
		<>
			<div className={styles.layout}>
				<div>
					<PageHeading title="Tell us a film you like" subtitle="We’ll suggest other films you might like" align="start" />
					<FilmSearchPanel variant="inline" />
					<PopularFilmsRow className={styles.popularRow} />
				</div>
				<aside className={styles.howItWorks}>
					<HowItWorks />
				</aside>
			</div>
			<SharedHistorySection />
		</>
	);
}
