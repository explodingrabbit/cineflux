import styles from './PageHeading.module.css';

type PageHeadingProps = {
	title: string;
	subtitle: string;
};

// Shared centered page-heading treatment — used by both NewUserHome ("Tell
// us a film you like") and ReturningUserHome ("What to watch?"), the two
// landing layouts dispatched from app/page.tsx.
export default function PageHeading({ title, subtitle }: PageHeadingProps) {
	return (
		<div className={styles.header}>
			<h1 className={styles.title}>{title}</h1>
			<p className={styles.subtitle}>{subtitle}</p>
		</div>
	);
}
