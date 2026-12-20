'use client';

import { CaretLeftIcon } from '@phosphor-icons/react';
import FilmPoster from './FilmPoster';
import styles from './MobileBackRow.module.css';

type MobileBackRowProps = {
	// Where Back goes, e.g. a film's title. Absent: a plain "Back".
	label?: string;
	posterPath?: string | null;
	onBack: () => void;
};

// Takes the header's place at the top of a full-screen sheet, so the way out
// sits where the header was and says what it returns to.
export default function MobileBackRow({ label, posterPath, onBack }: MobileBackRowProps) {
	let content;
	if (label) {
		content = (
			<>
				{posterPath !== undefined && (
					<FilmPoster posterPath={posterPath} alt="" width={32} height={48} posterSize={92} className={styles.poster} />
				)}
				<span className={styles.text}>
					<span className={styles.eyebrow}>Back to</span>{' '}
					<span className={styles.label}>{label}</span>
				</span>
			</>
		);
	} else {
		content = <span className={styles.label}>Back</span>;
	}

	return (
		<div className={styles.row}>
			<button type="button" className={styles.button} onClick={onBack}>
				<CaretLeftIcon size={18} weight="bold" aria-hidden="true" className={styles.caret} />
				{content}
			</button>
		</div>
	);
}
