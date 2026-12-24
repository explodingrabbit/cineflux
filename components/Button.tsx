'use client';

import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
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
	// One-shot action that deletes something, e.g. confirming "Stop sharing".
	destructive?: boolean;
	fullWidth?: boolean;
	size?: 'md' | 'sm';
	// Icon above the label instead of beside it — for buttons identified as
	// much by their icon as their text (e.g. tone poles).
	stacked?: boolean;
	// Smaller text and padding on phone widths, with the label wrapping rather
	// than overflowing — for buttons that share a row there.
	compactOnMobile?: boolean;
	// Just the icon on phone widths. The label stays the button's accessible
	// name there, so it needs no aria-label of its own.
	iconOnlyOnMobile?: boolean;
	ref?: Ref<HTMLButtonElement>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

export default function Button({
	icon,
	children,
	isActive,
	commit,
	destructive,
	fullWidth,
	size = 'md',
	stacked,
	compactOnMobile,
	iconOnlyOnMobile,
	type = 'button',
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${styles.button} ${size === 'sm' ? styles.sm : ''} ${isActive ? styles.active : ''} ${commit ? styles.commit : ''} ${destructive ? styles.destructive : ''} ${fullWidth ? styles.fullWidth : ''} ${stacked ? styles.stacked : ''} ${compactOnMobile ? styles.compactOnMobile : ''}`}
			aria-pressed={isActive !== undefined ? isActive : undefined}
			{...rest}
		>
			{icon}
			{iconOnlyOnMobile ? <span className={styles.labelHiddenOnMobile}>{children}</span> : children}
		</button>
	);
}
