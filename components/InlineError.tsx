import type { ReactNode } from 'react';
import styles from './InlineError.module.css';

type InlineErrorProps = {
	children: ReactNode;
	// Left for an enclosing polite live region to read out, rather than
	// interrupting.
	polite?: boolean;
};

// A short error beside what failed, read out as soon as it appears.
export default function InlineError({ children, polite }: InlineErrorProps) {
	return <p className={styles.error} role={polite ? undefined : 'alert'}>{children}</p>;
}
