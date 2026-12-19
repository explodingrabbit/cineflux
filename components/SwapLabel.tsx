import styles from './SwapLabel.module.css';

type SwapLabelProps<T extends string> = {
	labels: readonly T[];
	current: T;
};

// Shows one of several labels, with every one laid over the others so it's
// always as wide as the widest and nothing moves when the label changes.
export default function SwapLabel<T extends string>({ labels, current }: SwapLabelProps<T>) {
	return (
		<span className={styles.labels}>
			{labels.map(option => (
				<span key={option} className={option === current ? undefined : styles.hidden} aria-hidden={option !== current}>
					{option}
				</span>
			))}
		</span>
	);
}
