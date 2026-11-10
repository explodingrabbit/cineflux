import type { ReactNode } from 'react';
import styles from './SectionHeader.module.css';

type SectionHeaderProps = {
	eyebrow?: string;
	// Without one, the eyebrow is the heading, keeping its eyebrow look.
	title?: ReactNode;
	titleId?: string;
	headingLevel: 2 | 3;
	// Sits on the title's baseline, e.g. a count.
	titleAside?: ReactNode;
	subtitle?: ReactNode;
};

export default function SectionHeader({ eyebrow, title, titleId, headingLevel, titleAside, subtitle }: SectionHeaderProps) {
	const Heading = headingLevel === 2 ? 'h2' : 'h3';

	let heading: ReactNode;
	if (title) {
		heading = (
			<>
				{eyebrow && <span className={styles.eyebrow}>{eyebrow}</span>}
				<div className={styles.titleRow}>
					<Heading id={titleId} className={styles.title}>{title}</Heading>
					{titleAside && <span className={styles.titleAside}>{titleAside}</span>}
				</div>
			</>
		);
	} else {
		heading = (
			<div className={styles.titleRow}>
				<Heading id={titleId} className={styles.eyebrow}>{eyebrow}</Heading>
				{titleAside && <span className={styles.titleAside}>{titleAside}</span>}
			</div>
		);
	}

	return (
		<div className={styles.header}>
			{heading}
			{subtitle && <p className={styles.subtitle}>{subtitle}</p>}
		</div>
	);
}
