'use client';

import type { CSSProperties } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import { useFilmPanelMeta } from '@/lib/hooks/useFilmPanelMeta';
import FilmIdentity from './FilmIdentity';
import FilmMetaSummary from './FilmMetaSummary';
import type { HighlightedPathFilm } from './PathFilmCard';
import Spinner from './Spinner';
import styles from './PathFilmReasonPanel.module.css';

type PathFilmReasonPanelProps = {
	highlighted: HighlightedPathFilm | null;
};

type AnchorPanelStyle = CSSProperties & { '--active-anchor'?: string };

export const PathFilmReasonPanel = ({ highlighted }: PathFilmReasonPanelProps) => {
	const { meta, isLoading } = useFilmPanelMeta(highlighted?.filmId ?? null);
	const style = highlighted
		? ({ '--active-anchor': highlighted.anchorName } as AnchorPanelStyle)
		: undefined;
	const title = highlighted?.title;
	const hasDetails = Boolean(title) || isLoading || meta !== null;

	let detailsState: 'loading' | 'ready' | undefined;
	if (isLoading) {
		detailsState = 'loading';
	} else if (meta) {
		detailsState = 'ready';
	}

	return (
		<div
			className={`${styles.panel} ${highlighted ? styles.panelVisible : ''}`}
			style={style}
			aria-hidden="true"
		>
			{hasDetails && (
				<div className={styles.details} data-meta={detailsState}>
					<FilmIdentity
						title={title}
						year={highlighted?.year}
						credit={meta?.credit}
						tagline={meta?.tagline}
						headingAs="h4"
						size="sm"
					/>
					{isLoading && (
						<div className={styles.detailsLoading}>
							<Spinner />
						</div>
					)}
					{meta && <FilmMetaSummary {...meta} size="sm" />}
				</div>
			)}
			<div className={`${styles.reason} ${hasDetails ? styles.reasonBand : ''}`}>
				<p className={styles.panelLabel}>
					<InfoIcon size={16} weight="bold" color="var(--color-ink-500)" aria-hidden="true" />
					Why this film
				</p>
				<p className={styles.panelReason}>{highlighted?.reason}</p>
			</div>
		</div>
	);
};

export default PathFilmReasonPanel;
