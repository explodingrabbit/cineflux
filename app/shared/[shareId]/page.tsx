import type { Metadata } from 'next';
import SharedWatchlistBar from '@/components/SharedWatchlistBar';
import SharedWatchlistHome from '@/components/SharedWatchlistHome';
import styles from '../../page.module.css';

export const metadata: Metadata = {
	title: 'A shared watchlist',
	robots: { index: false },
};

export default async function SharedWatchlistPage({ params }: PageProps<'/shared/[shareId]'>) {
	const { shareId } = await params;

	return (
		<>
			<SharedWatchlistBar shareId={shareId} />
			<div className={styles.page}>
				<main className={styles.main}>
					<SharedWatchlistHome shareId={shareId} />
				</main>
			</div>
		</>
	);
}
