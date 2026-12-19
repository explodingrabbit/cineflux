'use client';

import type { ReactNode } from 'react';
import styles from './FilterSection.module.css';

type FilterSectionProps = {
	title: string;
	// Rendered alongside the title in the heading row — e.g. an enable
	// switch. Omitted by a panel with no such control (Mood, Genre).
	headingExtra?: ReactNode;
	// Lets the sheet find this section to scroll to it.
	anchor?: string;
	children: ReactNode;
};

// Shared chrome for a section of the watchlist's filter sheet (Mood, Genre,
// Watch providers): the heading row plus the top border/spacing that
// separates it from the section before it.
export default function FilterSection({ title, headingExtra, anchor, children }: FilterSectionProps) {
	return (
		<section className={styles.section} data-filter-section={anchor}>
			<div className={styles.heading}>
				<h3 className={styles.headingText}>{title}</h3>
				{headingExtra}
			</div>
			{children}
		</section>
	);
}
