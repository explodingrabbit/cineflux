import type { ReactNode } from 'react';
import styles from './Tag.module.css';

type TagProps = {
	children: ReactNode;
	icon?: ReactNode;
	variant?: 'filled' | 'muted';
	size?: 'md' | 'sm';
	// Drops to the small size inside a container named compact.
	compact?: boolean;
};

export default function Tag({ children, icon, variant = 'filled', size = 'md', compact = false }: TagProps) {
	return (
		<span className={`${styles.tag} ${variant === 'muted' ? styles.muted : ''} ${size === 'sm' ? styles.sm : ''} ${compact ? styles.compact : ''}`}>
			{icon}
			{children}
		</span>
	);
}
