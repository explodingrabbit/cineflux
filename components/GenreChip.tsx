'use client';

import Button from './Button';
import styles from './GenreChip.module.css';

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
			<span className={`${styles.count} ${selected ? styles.countActive : ''}`}>{count}</span>
		</Button>
	);
}
