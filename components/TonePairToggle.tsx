'use client';

import Button from './Button';
import styles from './TonePairToggle.module.css';

type TonePairToggleProps = {
	// Visually hidden group label (e.g. "Energy") — the two visible labels
	// are the poles, not the axis name.
	legend: string;
	negativeLabel: string;
	positiveLabel: string;
	value: -1 | 0 | 1;
	onChange: (value: -1 | 0 | 1) => void;
};

export default function TonePairToggle({
	legend,
	negativeLabel,
	positiveLabel,
	value,
	onChange,
}: TonePairToggleProps) {
	// Picking the already-active side clears it back to "Any"; picking the
	// other side just moves the pick, since `value` can only hold one side.
	const toggle = (side: -1 | 1) => onChange(value === side ? 0 : side);

	return (
		<div className={styles.group} role="group" aria-label={legend}>
			<Button isActive={value === -1} onClick={() => toggle(-1)}>
				{negativeLabel}
			</Button>
			<Button isActive={value === 1} onClick={() => toggle(1)}>
				{positiveLabel}
			</Button>
		</div>
	);
}
