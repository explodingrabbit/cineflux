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
};

export default function PathsTabPanel({ isLoading, error, groups, currentFilmId, loadingMessage }: PathsTabPanelProps) {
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
