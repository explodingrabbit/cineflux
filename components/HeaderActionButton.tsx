'use client';

import type { CSSProperties, ReactNode } from 'react';
import styles from './HeaderActionButton.module.css';

type HeaderActionButtonProps = {
	icon: ReactNode;
	label: string;
	ariaLabel: string;
	isActive: boolean;
	hoverColor: string;
	badgeCount?: number;
	onClick: () => void;
};

export default function HeaderActionButton({
	icon,
	label,
	ariaLabel,
	isActive,
	hoverColor,
	badgeCount,
	onClick,
}: HeaderActionButtonProps) {
	return (
		<button
			type="button"
			className={styles.toggle}
			style={{ '--hover-color': hoverColor } as CSSProperties}
			aria-label={ariaLabel}
			aria-expanded={isActive}
			onClick={onClick}
		>
			<span className={styles.iconWrap}>
				{icon}
				{typeof badgeCount === 'number' && badgeCount > 0 && (
					<span className={styles.badge}>{badgeCount}</span>
				)}
			</span>
			<span className={styles.label}>{label}</span>
		</button>
	);
}
