'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './Button.module.css';

type ButtonProps = {
	icon?: ReactNode;
	children: ReactNode;
	isActive?: boolean;
	fullWidth?: boolean;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

export default function Button({
	icon,
	children,
	isActive,
	fullWidth,
	type = 'button',
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${styles.button} ${isActive ? styles.active : ''} ${fullWidth ? styles.fullWidth : ''}`}
			aria-pressed={isActive !== undefined ? isActive : undefined}
			{...rest}
		>
			{icon}
			{children}
		</button>
	);
}
