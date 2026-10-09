'use client';

import { CheckIcon } from '@phosphor-icons/react';
import styles from './PosterWatchedToggle.module.css';

type PosterWatchedToggleProps = {
	checked: boolean;
	label: string;
	onChange: () => void;
	// Lets a caller control this control's own visibility/position (e.g.
	// hidden until its poster is hovered/focused) without this component
	// needing to know what it's layered over — see FilmGridCard.module.css's
	// own .watchedToggle.
	className?: string;
};

// A checkbox meant to sit over a poster's corner (see FilmPoster's `overlay`
// slot) — the bare chip shape matches WatchStatusBadge's own there, growing
// into a "Watched" pill once checked so the label has somewhere to go.
export default function PosterWatchedToggle({ checked, label, onChange, className }: PosterWatchedToggleProps) {
	return (
		<button
			type="button"
			role="checkbox"
			aria-checked={checked}
			aria-label={label}
			className={`${styles.toggle} ${className ?? ''}`}
			onClick={e => {
				e.preventDefault();
				e.stopPropagation();
				onChange();
			}}
		>
			{checked && <span className={styles.text}>Watched</span>}
			{checked && <CheckIcon weight="bold" aria-hidden="true" />}
		</button>
	);
}
