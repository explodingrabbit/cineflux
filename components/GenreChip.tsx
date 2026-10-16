'use client';

import Button from './Button';
import CountPill from './CountPill';

type GenreChipProps = {
	name: string;
	count: number;
	selected: boolean;
	onToggle: () => void;
};

export default function GenreChip({ name, count, selected, onToggle }: GenreChipProps) {
	return (
		<Button size="sm" isActive={selected} onClick={onToggle}>
			{name}
			<CountPill count={count} isActive={selected} />
		</Button>
	);
}
