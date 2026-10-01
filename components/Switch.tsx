'use client';

import styles from './Switch.module.css';

type SwitchProps = {
	checked: boolean;
	onChange: (checked: boolean) => void;
	// The caller is expected to already show its own visible label next to
	// this (e.g. a section heading) — this is the accessible name only.
	label: string;
};

export default function Switch({ checked, onChange, label }: SwitchProps) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			aria-label={label}
			className={`${styles.track} ${checked ? styles.on : ''}`}
			onClick={() => onChange(!checked)}
		>
			<span className={styles.knob} />
		</button>
	);
}
