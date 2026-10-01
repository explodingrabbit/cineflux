import LoadingIndicator from './LoadingIndicator';
import PathSection from './PathSection';
import type { SuggestionGroup } from '@/lib/suggestions/types';
import styles from './PathsTabPanel.module.css';

type PathsTabPanelProps = {
	isLoading: boolean;
	error: string | null;
	groups: SuggestionGroup[] | undefined;
	currentFilmId: number;
	loadingMessage: string;
	// Shown only once `groups` has actually loaded and come back genuinely
	// empty (an empty array, not `undefined` — which still means loading).
	// Without this, a film whose people/lineage/etc. turned up nothing
	// renders a blank tab with no explanation.
	emptyMessage?: string;
};

export default function PathsTabPanel({ isLoading, error, groups, currentFilmId, loadingMessage, emptyMessage }: PathsTabPanelProps) {
	return (
		<>
			{isLoading && (
				<div className={styles.pathsLoading}>
					<LoadingIndicator message={loadingMessage} />
				</div>
			)}

			{!isLoading && error && (
				<div className={styles.pathsStatus}>
					<p className={styles.pathsError}>{error}</p>
				</div>
			)}

			{!isLoading && !error && groups && groups.length === 0 && emptyMessage && (
				<div className={styles.pathsStatus}>
					<p>{emptyMessage}</p>
				</div>
			)}

			{!isLoading && !error && groups && groups.length > 0 && (
				<div className={styles.pathsContainer}>
					{groups.map((group, index) => (
						<PathSection key={index} path={group} currentFilmId={currentFilmId} />
					))}
				</div>
			)}
		</>
	);
}
