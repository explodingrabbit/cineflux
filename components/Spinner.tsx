import { CircleNotch } from '@phosphor-icons/react';
import styles from './Spinner.module.css';

type SpinnerProps = {
	size?: number;
};

export default function Spinner({ size = 16 }: SpinnerProps) {
	return (
		<CircleNotch
			size={size}
			weight="bold"
			className={styles.spinner}
			aria-hidden="true"
		/>
	);
}
