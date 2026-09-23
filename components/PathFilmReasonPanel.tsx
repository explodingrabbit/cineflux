'use client';

import type { CSSProperties } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import type { HighlightedPathFilm } from './PathFilmCard';
import styles from './PathFilmReasonPanel.module.css';

type PathFilmReasonPanelProps = {
	highlighted: HighlightedPathFilm | null;
};

type AnchorPanelStyle = CSSProperties & { '--active-anchor'?: string };

export const PathFilmReasonPanel = ({ highlighted }: PathFilmReasonPanelProps) => {
	const style = highlighted
		? ({ '--active-anchor': highlighted.anchorName } as AnchorPanelStyle)
		: undefined;

	return (
		<div
			className={`${styles.panel} ${highlighted ? styles.panelVisible : ''}`}
			style={style}
			aria-hidden="true"
		>
			<p className={styles.panelLabel}>
				<InfoIcon size={16} weight="bold" color="var(--color-ink-500)" aria-hidden="true" />
				Why this film
			</p>
			<p className={styles.panelReason}>{highlighted?.reason}</p>
		</div>
	);
};

export default PathFilmReasonPanel;
