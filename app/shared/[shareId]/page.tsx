import type { Metadata } from 'next';
import SharedWatchlistBar from '@/components/SharedWatchlistBar';
import SharedWatchlistHome from '@/components/SharedWatchlistHome';
import { pageMetadata, SITE_DESCRIPTION } from '@/lib/site-metadata';
import { isShareId } from '@/lib/watchlist/shareId';
import { getShare } from '@/lib/watchlist/shares';
import styles from '../../page.module.css';

const UNNAMED_TITLE = 'A shared watchlist';

// The name is public to anyone with the link, link previews included. A
// failed lookup falls back to the unnamed title rather than failing the page,
// which loads the list itself.
async function sharedWatchlistTitle(shareId: string): Promise<string> {
	if (!isShareId(shareId)) return UNNAMED_TITLE;
	try {
		const share = await getShare(shareId);
		return share?.name || UNNAMED_TITLE;
	} catch (error) {
		console.error('[shared] Failed to look up share name for metadata', error);
		return UNNAMED_TITLE;
	}
}

export async function generateMetadata({ params }: PageProps<'/shared/[shareId]'>): Promise<Metadata> {
	const { shareId } = await params;
	return {
		...pageMetadata({
			title: await sharedWatchlistTitle(shareId),
			description: SITE_DESCRIPTION,
			path: `/shared/${shareId}`,
		}),
		robots: { index: false },
	};
}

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
