import { InfoIcon } from '@phosphor-icons/react';
import styles from './FilmReason.module.css';

type FilmReasonProps = {
	reason: string;
	// Layout from the caller, e.g. rounded corners or spacing.
	className?: string;
};

// Why a film was suggested, washed with the accent of the section it's in.
export default function FilmReason({ reason, className }: FilmReasonProps) {
	return (
		<div className={`${styles.reason} ${className ?? ''}`}>
			<p className={styles.label}>
				<InfoIcon size={16} weight="bold" aria-hidden="true" />
				Why this film
			</p>
			<p className={styles.text}>{reason}</p>
		</div>
	);
}
