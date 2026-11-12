'use client';

import type { CSSProperties } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import { useFilmPanelMeta } from '@/lib/hooks/useFilmPanelMeta';
import type { HoverPanelFilm } from '@/lib/hooks/useFilmHoverPanel';
//import Spinner from './Spinner';
import Tag from './Tag';
import styles from './FilmHoverPanel.module.css';

type FilmHoverPanelProps = {
	highlighted: HoverPanelFilm | null;
};

type AnchorPanelStyle = CSSProperties & { '--active-anchor'?: string };

export const FilmHoverPanel = ({ highlighted }: FilmHoverPanelProps) => {
	const { meta, isLoading } = useFilmPanelMeta(highlighted?.filmId ?? null);
	const style = highlighted
		? ({ '--active-anchor': highlighted.anchorName } as AnchorPanelStyle)
		: undefined;
	const reason = highlighted?.reason;
	// A film with no reason has nothing to show until its details arrive, so
	// the panel holds back rather than opening on a spinner alone.
	const isShown = highlighted !== null && Boolean(reason || meta);
	const isDeferred = highlighted !== null && !reason;

	return (
		<div
			className={`${styles.panel} ${isShown ? styles.panelVisible : ''} ${isDeferred ? styles.panelDeferred : ''}`}
			style={style}
			aria-hidden="true"
		>
			{reason && (
				<div className={styles.reason}>
					<p className={styles.panelLabel}>
						<InfoIcon size={16} weight="bold" aria-hidden="true" />
						Why this film
					</p>
					<p className={styles.panelReason}>{reason}</p>
				</div>
			)}
			{isLoading && reason && (
				<div className={`${styles.facts} ${styles.factsLoading}`} data-meta="loading">
					<div className={styles.factsSizer}>
						<div className={styles.genres}>
							<Tag size="sm" variant="muted">&nbsp;</Tag>
						</div>
						<p className={`${styles.overview} ${styles.overviewSizer}`} />
					</div>
					{/* <Spinner /> */}
				</div>
			)}
			{meta && (
				<div className={`${styles.facts} ${reason ? styles.factsFadeIn : ''}`} data-meta="ready">
					{meta.genres.length > 0 && (
						<div className={styles.genres}>
							{meta.genres.map(genre => <Tag key={genre} size="sm" variant="muted">{genre}</Tag>)}
						</div>
					)}
					{meta.overview && <p className={styles.overview}>{meta.overview}</p>}
				</div>
			)}
		</div>
	);
};

export default FilmHoverPanel;
