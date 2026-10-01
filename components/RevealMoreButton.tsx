'use client';

import styles from './RevealMoreButton.module.css';

type RevealMoreButtonProps = {
	// Renders nothing once this reaches 0 — pair with useRevealList's own
	// hiddenCount, which is already 0 once expanded, so a caller never needs
	// a separate "already revealed" check of its own.
	hiddenCount: number;
	onClick: () => void;
};

export default function RevealMoreButton({ hiddenCount, onClick }: RevealMoreButtonProps) {
	if (hiddenCount <= 0) return null;

	return (
		<button type="button" className={styles.moreChip} onClick={onClick}>
			+ {hiddenCount} more
		</button>
	);
}
