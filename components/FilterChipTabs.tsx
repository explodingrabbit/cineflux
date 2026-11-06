'use client';

import type { KeyboardEvent } from 'react';
import FilterChip from './FilterChip';
import styles from './FilterChipTabs.module.css';

export type FilterChipTabOption<T extends string> = {
	value: T;
	// The tab element's id, for the controlled panel's aria-labelledby.
	id: string;
	label: string;
	count: number;
};

type FilterChipTabsProps<T extends string> = {
	label: string;
	options: FilterChipTabOption<T>[];
	value: T;
	onChange: (value: T) => void;
	panelId: string;
	className?: string;
};

// Declared with `function`, not an arrow const, to sidestep the
// JSX/generic-arrow-function parsing ambiguity in .tsx files.
function FilterChipTabs<T extends string>({ label, options, value, onChange, panelId, className }: FilterChipTabsProps<T>) {
	// Only the selected tab is in the Tab order; arrow keys move between tabs
	// and select as they go, since switching is instant.
	const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
		let next: number;
		if (event.key === 'ArrowRight') {
			next = (index + 1) % options.length;
		} else if (event.key === 'ArrowLeft') {
			next = (index - 1 + options.length) % options.length;
		} else if (event.key === 'Home') {
			next = 0;
		} else if (event.key === 'End') {
			next = options.length - 1;
		} else {
			return;
		}
		event.preventDefault();
		onChange(options[next].value);
		document.getElementById(options[next].id)?.focus();
	};

	return (
		<div role="tablist" aria-label={label} className={`${styles.tabs} ${className ?? ''}`}>
			{options.map((option, index) => {
				const isSelected = option.value === value;
				return (
					<FilterChip
						key={option.value}
						role="tab"
						id={option.id}
						label={option.label}
						count={option.count}
						selected={isSelected}
						tabIndex={isSelected ? 0 : -1}
						aria-controls={panelId}
						onClick={() => onChange(option.value)}
						onKeyDown={event => handleKeyDown(event, index)}
					/>
				);
			})}
		</div>
	);
}

export default FilterChipTabs;
