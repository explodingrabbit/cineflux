'use client';

import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import styles from './IconButton.module.css';

type IconButtonProps = {
	// The button's accessible name, since it shows no text.
	label: string;
	icon: ReactNode;
	// plain: borderless, e.g. a dialog's close button. filled: borderless on
	// a solid round fill, e.g. over content that scrolls under it.
	variant?: 'plain' | 'filled';
	className?: string;
	ref?: Ref<HTMLButtonElement>;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children' | 'aria-label'>;

export default function IconButton({ label, icon, variant = 'plain', className, type = 'button', ...rest }: IconButtonProps) {
	return (
		<button
			type={type}
			className={`${styles.button} ${variant === 'filled' ? styles.filled : ''} ${className ?? ''}`}
			aria-label={label}
			{...rest}
		>
			{icon}
		</button>
	);
}
