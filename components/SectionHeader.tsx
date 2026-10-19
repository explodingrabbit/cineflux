import type { ReactNode } from 'react';
import styles from './SectionHeader.module.css';

type SectionHeaderProps = {
	eyebrow?: string;
	title: ReactNode;
	titleId?: string;
	headingLevel: 2 | 3;
	// Sits on the title's baseline, e.g. a count.
	titleAside?: ReactNode;
	subtitle?: ReactNode;
};

export default function SectionHeader({ eyebrow, title, titleId, headingLevel, titleAside, subtitle }: SectionHeaderProps) {
	const Heading = headingLevel === 2 ? 'h2' : 'h3';

	return (
		<div className={styles.header}>
			{eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
			<div className={styles.titleRow}>
				<Heading id={titleId} className={styles.title}>{title}</Heading>
				{titleAside && <span className={styles.titleAside}>{titleAside}</span>}
			</div>
			{subtitle && <p className={styles.subtitle}>{subtitle}</p>}
		</div>
	);
}
