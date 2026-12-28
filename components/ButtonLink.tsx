import type { ComponentProps, ReactNode } from 'react';
import Link from 'next/link';
import styles from './Button.module.css';

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, 'className'> & {
	children: ReactNode;
	// After the label, e.g. an arrow saying where it goes.
	trailingIcon?: ReactNode;
	fullWidth?: boolean;
};

// A link drawn as the standard Button, for an action that goes to a page.
export default function ButtonLink({ children, trailingIcon, fullWidth, ...linkProps }: ButtonLinkProps) {
	return (
		<Link {...linkProps} className={`${styles.button} ${styles.link} ${fullWidth ? styles.fullWidth : ''}`}>
			{children}
			{trailingIcon}
		</Link>
	);
}
