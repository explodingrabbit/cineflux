import type { ReactNode } from 'react';
import styles from './CompactTitle.module.css';

type CompactTitleProps = {
	title: string;
	meta?: ReactNode;
	className?: string;
};

// A bold title of up to two lines over a muted meta line, sized to sit
// beside a thumbnail poster.
export default function CompactTitle({ title, meta, className }: CompactTitleProps) {
	return (
		<div className={`${styles.compactTitle} ${className ?? ''}`}>
			<span className={styles.title}>{title}</span>
			{meta && <span className={styles.meta}>{meta}</span>}
		</div>
	);
}
