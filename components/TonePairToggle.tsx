'use client';

import type { ReactNode } from 'react';
import Button from './Button';
import CountPill from './CountPill';
import Tooltip from './Tooltip';
import styles from './TonePairToggle.module.css';

type TonePairToggleProps = {
	// Visually hidden group label (e.g. "Energy") — the two visible labels
	// are the poles, not the axis name.
	legend: string;
	negativeLabel: string;
	positiveLabel: string;
	negativeIcon?: ReactNode;
	positiveIcon?: ReactNode;
	// How many results picking each side would add. Omitted, no count shows.
	negativeCount?: number;
	positiveCount?: number;
	// Why a side with a count of 0 can't be picked.
	emptyReason?: string;
	value: -1 | 0 | 1;
	onChange: (value: -1 | 0 | 1) => void;
};

export default function TonePairToggle({
	legend,
	negativeLabel,
	positiveLabel,
	negativeIcon,
	positiveIcon,
	negativeCount,
	positiveCount,
	emptyReason = 'Nothing to show',
	value,
	onChange,
}: TonePairToggleProps) {
	// Picking the already-active side clears it back to "Any"; picking the
	// other side just moves the pick, since `value` can only hold one side.
	const toggle = (side: -1 | 1) => onChange(value === side ? 0 : side);

	const renderSide = (side: -1 | 1, label: string, icon: ReactNode, count: number | undefined) => {
		const isActive = value === side;
		// A picked side stays pressable at 0, so it can still be unpicked.
		const isEmpty = count === 0 && !isActive;
		const sideClassName = `${styles.side} ${isActive ? styles.raised : ''}`;
		const button = (describedBy?: string) => (
			<Button
				stacked
				icon={icon}
				isActive={isActive}
				aria-disabled={isEmpty || undefined}
				aria-describedby={describedBy}
				onClick={isEmpty ? undefined : () => toggle(side)}
			>
				<span className={styles.label}>
					<span className={styles.labelText}>{label}</span>
					{count !== undefined && <CountPill count={count} isActive={isActive} />}
				</span>
			</Button>
		);

		return isEmpty ? (
			<Tooltip key={side} text={emptyReason} align={side === 1 ? 'end' : 'start'} className={sideClassName}>
				{button}
			</Tooltip>
		) : (
			<span key={side} className={sideClassName}>
				{button()}
			</span>
		);
	};

	return (
		<div className={styles.group} role="group" aria-label={legend}>
			{renderSide(-1, negativeLabel, negativeIcon, negativeCount)}
			{renderSide(1, positiveLabel, positiveIcon, positiveCount)}
		</div>
	);
}
