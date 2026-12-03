import type { ReactNode } from 'react';
import styles from './FilmCaption.module.css';

type FilmCaptionProps = {
	title: string;
	meta?: ReactNode;
	titleAs?: 'h4' | 'span';
};

// A film's title over a small muted meta line, such as its year.
export default function FilmCaption({ title, meta, titleAs: Title = 'span' }: FilmCaptionProps) {
	return (
		<div className={styles.caption}>
			<Title className={styles.title}>{title}</Title>
			{meta && <span className={styles.meta}>{meta}</span>}
		</div>
	);
}
