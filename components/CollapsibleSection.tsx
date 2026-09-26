'use client';

import type { ReactNode } from 'react';
import styles from './CollapsibleSection.module.css';

type CollapsibleSectionProps = {
	label: string;
	count: number;
	defaultOpen?: boolean;
	children: ReactNode;
};

export default function CollapsibleSection({ label, count, defaultOpen, children }: CollapsibleSectionProps) {
	return (
		<details className={styles.section} open={defaultOpen}>
			<summary className={styles.summary}>{label} ({count})</summary>
			<ul className={styles.list}>{children}</ul>
		</details>
	);
}
