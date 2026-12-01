import type { ReactNode } from 'react';
import styles from './Tag.module.css';

type TagProps = {
	children: ReactNode;
	icon?: ReactNode;
	variant?: 'filled' | 'muted';
	size?: 'md' | 'sm';
	// Drops to the small size on phone widths.
	compactOnMobile?: boolean;
};

export default function Tag({ children, icon, variant = 'filled', size = 'md', compactOnMobile = false }: TagProps) {
	return (
		<span className={`${styles.tag} ${variant === 'muted' ? styles.muted : ''} ${size === 'sm' ? styles.sm : ''} ${compactOnMobile ? styles.compactOnMobile : ''}`}>
			{icon}
			{children}
		</span>
	);
}
