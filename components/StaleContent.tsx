import type { ReactNode } from 'react';
import styles from './StaleContent.module.css';

type StaleContentProps = {
	// True while the children still show an earlier state that's about to be
	// replaced.
	isStale: boolean;
	children: ReactNode;
};

// Dims content that's catching up, and marks it busy for assistive tech.
export default function StaleContent({ isStale, children }: StaleContentProps) {
	return (
		<div className={styles.content} data-stale={isStale} aria-busy={isStale}>
			{children}
		</div>
	);
}
