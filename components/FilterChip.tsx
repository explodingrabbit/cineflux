'use client';

import type { ButtonHTMLAttributes } from 'react';
import Button from './Button';
import CountPill from './CountPill';

type FilterChipProps = {
	label: string;
	count: number;
	selected: boolean;
	onClick: () => void;
	// 'tab' for a chip in a tablist, where selection is one-of-many rather
	// than an on/off toggle.
	role?: 'tab';
} & Pick<ButtonHTMLAttributes<HTMLButtonElement>, 'id' | 'tabIndex' | 'onKeyDown' | 'aria-controls'>;

export default function FilterChip({ label, count, selected, onClick, role, ...rest }: FilterChipProps) {
	let selectionProps = {};
	if (role === 'tab') {
		selectionProps = { role: 'tab', 'aria-selected': selected, 'aria-pressed': undefined };
	}

	return (
		// Named explicitly: computed from the content, the name can run the label
		// and count together ("Drama12") wherever the browser adds no space.
		<Button size="sm" isActive={selected} onClick={onClick} aria-label={`${label}, ${count}`} {...selectionProps} {...rest}>
			{label}
			<CountPill count={count} isActive={selected} />
		</Button>
	);
}
