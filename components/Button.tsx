'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

type ButtonProps = {
	icon?: ReactNode;
	children: ReactNode;
	isActive?: boolean;
	// One-shot committing action (e.g. "Continue with Google") — a solid
	// accent fill, distinct from isActive's toggle wash. Mutually exclusive
	// with isActive in practice: a commit button never has a persistent
	// on/off state.
	commit?: boolean;
	fullWidth?: boolean;
	// 'slim' is 36px tall, rising to 44px on phone widths for touch.
	size?: 'md' | 'sm' | 'slim';
	// Icon above the label instead of beside it — for buttons identified as
	// much by their icon as their text (e.g. tone poles).
	stacked?: boolean;
	// Smaller text and padding on phone widths, with the label wrapping rather
	// than overflowing — for buttons that share a row there.
	compactOnMobile?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

export default function Button({
	icon,
	children,
	isActive,
	commit,
	fullWidth,
	size = 'md',
	stacked,
	compactOnMobile,
	type = 'button',
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${styles.button} ${size === 'sm' ? styles.sm : ''} ${size === 'slim' ? styles.slim : ''} ${isActive ? styles.active : ''} ${commit ? styles.commit : ''} ${fullWidth ? styles.fullWidth : ''} ${stacked ? styles.stacked : ''} ${compactOnMobile ? styles.compactOnMobile : ''}`}
			aria-pressed={isActive !== undefined ? isActive : undefined}
			{...rest}
		>
			{icon}
			{children}
		</button>
	);
}
