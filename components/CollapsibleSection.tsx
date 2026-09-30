'use client';

import type { ReactNode, Ref } from 'react';
import styles from './CollapsibleSection.module.css';

type CollapsibleSectionProps = {
	label: string;
	count: number;
	defaultOpen?: boolean;
	// For a caller that needs to programmatically focus this section's
	// summary later (e.g. restoring focus after a row disappears from it) —
	// see WatchlistPanel's Watched section.
	summaryRef?: Ref<HTMLElement>;
	summaryTabIndex?: number;
	children: ReactNode;
};

export default function CollapsibleSection({
	label,
	count,
	defaultOpen,
	summaryRef,
	summaryTabIndex,
	children,
}: CollapsibleSectionProps) {
	return (
		<details className={styles.section} open={defaultOpen}>
			<summary className={styles.summary} ref={summaryRef} tabIndex={summaryTabIndex}>
				{label} ({count})
			</summary>
			<ul className={styles.list}>{children}</ul>
		</details>
	);
}
