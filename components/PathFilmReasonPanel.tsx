'use client';

import type { CSSProperties } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import { useFilmPanelMeta } from '@/lib/hooks/useFilmPanelMeta';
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

	return (
		<div
			className={`${styles.panel} ${highlighted ? styles.panelVisible : ''}`}
			style={style}
			aria-hidden="true"
		>
			<div className={styles.reason}>
				<p className={styles.panelLabel}>
					<InfoIcon size={16} weight="bold" color="var(--color-ink-500)" aria-hidden="true" />
					Why this film
				</p>
				<p className={styles.panelReason}>{highlighted?.reason}</p>
			</div>
			{isLoading && (
				<div className={`${styles.meta} ${styles.metaLoading}`} data-meta="loading">
					<Spinner />
				</div>
			)}
			{meta && (
				<div className={styles.meta} data-meta="ready">
					<FilmMetaSummary {...meta} size="sm" />
				</div>
			)}
		</div>
	);
};

export default PathFilmReasonPanel;
