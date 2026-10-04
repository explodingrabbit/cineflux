'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './HeaderActionButton.module.css';

type HeaderActionButtonProps = {
	icon: ReactNode;
	label: string;
	ariaLabel: string;
	badgeCount?: number;
} & (
	// A toggle that opens/closes a panel in place — aria-expanded applies.
	| { onClick: () => void; isActive: boolean; href?: never; isCurrent?: never }
	// A real navigation link — aria-current applies instead.
	| { href: string; isCurrent?: boolean; onClick?: never; isActive?: never }
);

export default function HeaderActionButton(props: HeaderActionButtonProps) {
	const { icon, label, ariaLabel, badgeCount } = props;

	const content = (
		<>
			<span className={styles.iconWrap}>
				{icon}
				{typeof badgeCount === 'number' && badgeCount > 0 && (
					<span className={styles.badge}>{badgeCount}</span>
				)}
			</span>
			<span className={styles.label}>{label}</span>
		</>
	);

	if (props.href !== undefined) {
		return (
			<Link href={props.href} className={styles.toggle} aria-label={ariaLabel} aria-current={props.isCurrent ? 'page' : undefined}>
				{content}
			</Link>
		);
	}

	return (
		<button type="button" className={styles.toggle} aria-label={ariaLabel} aria-expanded={props.isActive} onClick={props.onClick}>
			{content}
		</button>
	);
}
