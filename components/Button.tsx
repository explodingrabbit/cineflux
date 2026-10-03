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
	size?: 'md' | 'sm';
	// Icon above the label instead of beside it — for buttons identified as
	// much by their icon as their text (e.g. TonePairToggle's tone poles).
	stacked?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

export default function Button({
	icon,
	children,
	isActive,
	commit,
	fullWidth,
	size = 'md',
	stacked,
	type = 'button',
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${styles.button} ${size === 'sm' ? styles.sm : ''} ${isActive ? styles.active : ''} ${commit ? styles.commit : ''} ${fullWidth ? styles.fullWidth : ''} ${stacked ? styles.stacked : ''}`}
			aria-pressed={isActive !== undefined ? isActive : undefined}
			{...rest}
		>
			{icon}
			{children}
		</button>
	);
}
