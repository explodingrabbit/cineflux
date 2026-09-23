'use client';

import type { CSSProperties } from 'react';
import styles from './SegmentedTabs.module.css';

export type SegmentedTabOption<T extends string> = {
	value: T;
	label: string;
	activeColor: string; // any valid CSS color value, e.g. 'var(--color-mode-theme)'
};

type SegmentedTabsProps<T extends string> = {
	options: SegmentedTabOption<T>[];
	value: T;
	onChange: (value: T) => void;
};

type TabStyle = CSSProperties & { '--tab-active-color'?: string };

// Declared with `function`, not an arrow const, to sidestep the
// JSX/generic-arrow-function parsing ambiguity in .tsx files.
function SegmentedTabs<T extends string>({ options, value, onChange }: SegmentedTabsProps<T>) {
	return (
		<div className={styles.tabs} role="tablist">
			{options.map((option) => {
				const isActive = option.value === value;
				const tabStyle = { '--tab-active-color': option.activeColor } as TabStyle;
				return (
					<button
						key={option.value}
						type="button"
						role="tab"
						aria-selected={isActive}
						className={`${styles.tab} ${isActive ? styles.tabActive : ''}`}
						style={tabStyle}
						onClick={() => onChange(option.value)}
					>
						{option.label}
					</button>
				);
			})}
		</div>
	);
}

export default SegmentedTabs;
