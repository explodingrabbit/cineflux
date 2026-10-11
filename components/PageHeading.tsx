import styles from './PageHeading.module.css';

type PageHeadingProps = {
	title: string;
	subtitle: string;
	// 'start' left-aligns it at every width; centred headings already go
	// left-aligned on phones.
	align?: 'center' | 'start';
};

// Shared page-heading treatment for the landing layouts dispatched from
// app/page.tsx — NewUserHome ("Tell us a film you like"), SmallWatchlistHome
// and ReturningUserHome ("What to watch?").
export default function PageHeading({ title, subtitle, align = 'center' }: PageHeadingProps) {
	return (
		<div className={`${styles.header} ${align === 'start' ? styles.start : ''}`}>
			<h1 className={styles.title}>{title}</h1>
			<p className={styles.subtitle}>{subtitle}</p>
		</div>
	);
}
