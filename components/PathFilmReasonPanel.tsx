'use client';

import type { CSSProperties } from 'react';
import type { HoveredPathFilm } from './PathFilmCard';
import styles from './PathFilmReasonPanel.module.css';

type PathFilmReasonPanelProps = {
	hovered: HoveredPathFilm | null;
};

type AnchorPanelStyle = CSSProperties & { '--active-anchor'?: string };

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
			{hovered?.reason}
		</div>
	);
};

export default PathFilmReasonPanel;
