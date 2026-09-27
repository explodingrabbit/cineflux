import type { ReactNode } from 'react';
import styles from './Tag.module.css';

type TagProps = {
	children: ReactNode;
	variant?: 'filled' | 'muted';
};

export default function Tag({ children, variant = 'filled' }: TagProps) {
	return <span className={`${styles.tag} ${variant === 'muted' ? styles.muted : ''}`}>{children}</span>;
}
