import type { ReactNode } from 'react';
import LoadingIndicator from './LoadingIndicator';
import PathSection from './PathSection';
import { useResolvedPathFilms } from '@/lib/hooks/useResolvedPathFilms';
import { MODE_COLORS } from '@/lib/suggestions/mode-colors';
import { getDisplayKind, getEyebrowLabel, type SuggestionGroup } from '@/lib/suggestions/types';
import styles from './PathsTabPanel.module.css';

type SuggestionGroupSectionProps = {
	group: SuggestionGroup;
	currentFilmId: number;
	excludedFilmIds?: number[];
};

function SuggestionGroupSection({ group, currentFilmId, excludedFilmIds }: SuggestionGroupSectionProps) {
	const { resolvedFilms: unorderedFilms, isLoading } = useResolvedPathFilms(group.films, currentFilmId, excludedFilmIds);
	// Display-only — chronological order is meaningful for Lineage (it's
	// literally what the four categories are organized around) but not for
	// Thematic, whose curation order is part of the model's output. Sorting
	// here instead of at generation time means the cached data stays
	// unaffected by this; re-sort logic can change without invalidating or
	// regenerating anything.
	const resolvedFilms = group.category === 'lineage'
		? [...unorderedFilms].sort((a, b) => parseInt(a.release_year, 10) - parseInt(b.release_year, 10))
		: unorderedFilms;

	const eyebrow = getEyebrowLabel(group);
	// Title is model-written per film for both Thematic and Lineage (and is
	// the person's name for People), so it should always differ from the
	// fixed eyebrow — this is a defensive fallback for the rare case the
	// model echoes the category label back verbatim as its title, to avoid
	// showing the same text twice stacked.
	const showEyebrow = eyebrow.toLowerCase() !== group.title.toLowerCase();

	// AI-suggested titles that don't resolve against TMDB search are dropped
	// by useResolvedPathFilms. If that empties the whole group, the section
	// renders nothing rather than a header/explanation over an empty strip.
	return (
		<PathSection
			eyebrow={showEyebrow ? eyebrow : undefined}
			title={group.title}
			explanation={group.explanation}
			films={resolvedFilms}
			isLoading={isLoading}
			category={getDisplayKind(group)}
			accentColor={MODE_COLORS[group.category]}
		/>
	);
}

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
	// Rendered above the groups once they've loaded.
	leadingSection?: ReactNode;
	// Films already shown in the leading section, kept out of the groups.
	excludedFilmIds?: number[];
};

export default function PathsTabPanel({
	isLoading,
	error,
	groups,
	currentFilmId,
	loadingMessage,
	emptyMessage,
	leadingSection,
	excludedFilmIds,
}: PathsTabPanelProps) {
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
					{leadingSection}
					{groups.map((group, index) => (
						<SuggestionGroupSection
							key={index}
							group={group}
							currentFilmId={currentFilmId}
							excludedFilmIds={excludedFilmIds}
						/>
					))}
				</div>
			)}
		</>
	);
}
