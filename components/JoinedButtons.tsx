import type { ReactNode } from 'react';
import styles from './JoinedButtons.module.css';

type JoinedButtonsProps = {
	label: string;
	// The outer corners' radius.
	corners?: 'full' | 'sm';
	// sm: small labels and tight padding, for stacked buttons three to a
	// phone-width row.
	size?: 'md' | 'sm';
	// Buttons, each on its own or inside wrappers such as a Tooltip.
	children: ReactNode;
};

// Buttons side by side in equal widths, joined into one control: they share
// the edges between them, and only the outer corners are rounded.
export default function JoinedButtons({ label, corners = 'full', size = 'md', children }: JoinedButtonsProps) {
	return (
		<div role="group" aria-label={label} className={`${styles.group} ${corners === 'sm' ? styles.cornersSm : ''} ${size === 'sm' ? styles.sm : ''}`}>
			{children}
		</div>
	);
}
