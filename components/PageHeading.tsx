import type { ReactNode } from 'react';
import styles from './PageHeading.module.css';

type PageHeadingProps = {
	title: string;
	subtitle: string;
	// Sits at the end of the subtitle's line, e.g. a small action.
	subtitleAside?: ReactNode;
	// 'start' left-aligns it at every width; centred headings already go
	// left-aligned on phones.
	align?: 'center' | 'start';
};

export default function PageHeading({ title, subtitle, subtitleAside, align = 'center' }: PageHeadingProps) {
	return (
		<div className={`${styles.header} ${align === 'start' ? styles.start : ''}`}>
			<h1 className={styles.title}>{title}</h1>
			<p className={styles.subtitle}>
				{subtitle}
				{subtitleAside && <span className={styles.subtitleAside}>{subtitleAside}</span>}
			</p>
		</div>
	);
}
