'use client';

import type { CSSProperties } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import type { HoveredPathFilm } from './PathFilmCard';
import type { SuggestionBasis } from '@/lib/suggestions/types';
import styles from './PathFilmReasonPanel.module.css';

type PathFilmReasonPanelProps = {
	hovered: HoveredPathFilm | null;
};

type AnchorPanelStyle = CSSProperties & { '--active-anchor'?: string };

const BASIS_LABELS: Record<SuggestionBasis, string> = {
	citation_or_influence: 'Cited influence',
	remake_or_structural_twin: 'Structural twin',
	noted_kinship: 'Often compared',
};

export const PathFilmReasonPanel = ({ hovered }: PathFilmReasonPanelProps) => {
	const style = hovered
		? ({ '--active-anchor': hovered.anchorName } as AnchorPanelStyle)
		: undefined;

	return (
		<div
			className={`${styles.panel} ${hovered ? styles.panelVisible : ''}`}
			style={style}
			aria-hidden="true"
		>
			<p className={styles.panelLabel}>
				<InfoIcon size={16} weight="bold" color="var(--color-muted)" aria-hidden="true" />
				Why this pick
				{hovered?.basis && (
					<span className={styles.panelBasis}>{BASIS_LABELS[hovered.basis]}</span>
				)}
			</p>
			<p className={styles.panelReason}>{hovered?.reason}</p>
		</div>
	);
};

export default PathFilmReasonPanel;
