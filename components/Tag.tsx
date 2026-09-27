import type { ReactNode } from 'react';
import styles from './Tag.module.css';

type TagProps = {
	children: ReactNode;
	variant?: 'filled' | 'muted';
	size?: 'md' | 'sm';
};

export default function Tag({ children, variant = 'filled', size = 'md' }: TagProps) {
	return (
		<span className={`${styles.tag} ${variant === 'muted' ? styles.muted : ''} ${size === 'sm' ? styles.sm : ''}`}>
			{children}
		</span>
	);
}
