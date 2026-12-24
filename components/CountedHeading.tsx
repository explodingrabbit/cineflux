import type { ReactNode } from 'react';
import styles from './CountedHeading.module.css';

type CountedHeadingProps = {
	id?: string;
	icon?: ReactNode;
	label: string;
	count: number;
};

// A small heading over one group of a list, with how many it holds.
export default function CountedHeading({ id, icon, label, count }: CountedHeadingProps) {
	return (
		<h2 id={id} className={styles.heading}>
			{icon}
			{label}{' '}
			<span className={styles.count}>{count}</span>
		</h2>
	);
}
