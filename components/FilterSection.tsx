'use client';

import type { ReactNode } from 'react';
import styles from './FilterSection.module.css';

type FilterSectionProps = {
	title: string;
	// Rendered alongside the title in the heading row — e.g.
	// ProviderFilterPanel's enable Switch. Omitted by a panel with no such
	// control (Mood, Genre).
	headingExtra?: ReactNode;
	children: ReactNode;
};

// Shared chrome for a section of the watchlist's filter sheet (Mood, Genre,
// Watch providers): the heading row plus the top border/spacing that
// separates it from the section before it — every panel was hand-rolling
// an identical .section/.heading/.headingText, down to the same global
// eyebrowLabel composition.
export default function FilterSection({ title, headingExtra, children }: FilterSectionProps) {
	return (
		<section className={styles.section}>
			<div className={styles.heading}>
				<h3 className={styles.headingText}>{title}</h3>
				{headingExtra}
			</div>
			{children}
		</section>
	);
}
