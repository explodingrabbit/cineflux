import type { ReactNode } from 'react';
import styles from './DialogActions.module.css';

// A dialog's row of buttons, at its end. On a phone they share the row
// equally.
export default function DialogActions({ children }: { children: ReactNode }) {
	return <div className={styles.actions}>{children}</div>;
}
