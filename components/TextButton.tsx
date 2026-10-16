'use client';

import type { ButtonHTMLAttributes, ReactNode } from 'react';
import styles from './TextButton.module.css';

type TextButtonProps = {
	children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'>;

// An underlined accent-coloured action that sits in a line of text.
export default function TextButton({ children, type = 'button', ...rest }: TextButtonProps) {
	return (
		<button type={type} className={styles.button} {...rest}>
			{children}
		</button>
	);
}
