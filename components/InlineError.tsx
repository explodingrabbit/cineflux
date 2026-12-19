import type { ReactNode } from 'react';
import styles from './InlineError.module.css';

// A short error beside what failed, read out as soon as it appears.
export default function InlineError({ children }: { children: ReactNode }) {
	return <p className={styles.error} role="alert">{children}</p>;
}
