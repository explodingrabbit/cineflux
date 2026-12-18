import type { ReactNode } from 'react';
import styles from './PageHeading.module.css';

type PageHeadingProps = {
	title: string;
	subtitle: string;
	// Sits at the end of the subtitle's line, e.g. a small action.
	subtitleAside?: ReactNode;
	// An action level with the title, at the heading's end edge. Its row keeps
	// a 44px height on phones even while this is empty, so the page doesn't
	// move when it appears.
	titleAside?: ReactNode;
	// 'start' left-aligns it at every width; centred headings already go
	// left-aligned on phones.
	align?: 'center' | 'start';
};

export default function PageHeading({ title, subtitle, subtitleAside, titleAside, align = 'center' }: PageHeadingProps) {
	return (
		<div className={`${styles.header} ${align === 'start' ? styles.start : ''}`}>
			<div className={`${styles.titleRow} ${titleAside ? styles.hasAside : ''}`}>
				<h1 className={styles.title}>{title}</h1>
				{titleAside && <div className={styles.titleAside}>{titleAside}</div>}
			</div>
			<p className={styles.subtitle}>
				{subtitle}
				{subtitleAside && <span className={styles.subtitleAside}>{subtitleAside}</span>}
			</p>
		</div>
	);
}
