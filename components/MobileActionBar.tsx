'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import CountBadge from './CountBadge';
import styles from './MobileActionBar.module.css';

export type MobileActionBarItem = {
	key: string;
	icon: ReactNode;
	label: string;
	ariaLabel: string;
	badgeCount?: number;
} & (
	// Opens or closes something in place, so aria-expanded applies.
	| { onClick: () => void; isExpanded: boolean; href?: never; isCurrent?: never }
	| { href: string; isCurrent?: boolean; onClick?: () => void; replace?: boolean; isExpanded?: never }
);

type MobileActionBarProps = {
	items: MobileActionBarItem[];
	// viewport: fixed to the bottom of the screen. sheet: the last row of a
	// full-screen sheet, which covers the viewport copy.
	placement: 'viewport' | 'sheet';
};

// Only below the app's one breakpoint. The items are actions, not tabs:
// none is ever drawn as selected, so opening one never looks like leaving
// the page underneath.
export default function MobileActionBar({ items, placement }: MobileActionBarProps) {
	return (
		<nav
			aria-label="Main"
			className={`${styles.bar} ${placement === 'viewport' ? styles.viewport : ''}`}
			style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
		>
			{items.map(item => {
				const content = (
					<>
						<span className={styles.iconWrap}>
							{item.icon}
							<CountBadge count={item.badgeCount ?? 0} className={styles.badge} />
						</span>
						{item.label}
					</>
				);

				if (item.href !== undefined) {
					return (
						<Link
							key={item.key}
							href={item.href}
							className={styles.item}
							aria-label={item.ariaLabel}
							aria-current={item.isCurrent ? 'page' : undefined}
							onClick={item.onClick}
							replace={item.replace}
						>
							{content}
						</Link>
					);
				}

				return (
					<button
						key={item.key}
						type="button"
						className={styles.item}
						aria-label={item.ariaLabel}
						aria-expanded={item.isExpanded}
						onClick={item.onClick}
					>
						{content}
					</button>
				);
			})}
		</nav>
	);
}
