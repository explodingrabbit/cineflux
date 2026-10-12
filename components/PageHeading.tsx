import styles from './PageHeading.module.css';

type PageHeadingProps = {
	title: string;
	subtitle: string;
	// 'start' left-aligns it at every width; centred headings already go
	// left-aligned on phones.
	align?: 'center' | 'start';
};

export default function PageHeading({ title, subtitle, align = 'center' }: PageHeadingProps) {
	return (
		<div className={`${styles.header} ${align === 'start' ? styles.start : ''}`}>
			<h1 className={styles.title}>{title}</h1>
			<p className={styles.subtitle}>{subtitle}</p>
		</div>
	);
}
