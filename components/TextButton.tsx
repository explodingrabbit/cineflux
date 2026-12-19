'use client';

import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import styles from './TextButton.module.css';

type CommonProps = {
	icon?: ReactNode;
	children: ReactNode;
	className?: string;
	// For an action that deletes something, e.g. "Stop sharing".
	destructive?: boolean;
};

type TextButtonButtonProps = CommonProps & { href?: undefined } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'>;

type TextButtonLinkProps = CommonProps & Omit<ComponentProps<typeof Link>, 'className' | 'children'>;

type TextButtonProps = TextButtonButtonProps | TextButtonLinkProps;

// An underlined accent-coloured action that sits in a line of text: a link
// when given an href, a button otherwise.
export default function TextButton(props: TextButtonProps) {
	if (props.href !== undefined) {
		const { icon, children, className, destructive, ...rest } = props;
		return (
			<Link className={`${styles.button} ${destructive ? styles.destructive : ''} ${className ?? ''}`} {...rest}>
				{icon}
				{children}
			</Link>
		);
	}

	const { icon, children, className, destructive, type = 'button', ...rest } = props;
	return (
		<button type={type} className={`${styles.button} ${destructive ? styles.destructive : ''} ${className ?? ''}`} {...rest}>
			{icon}
			{children}
		</button>
	);
}
