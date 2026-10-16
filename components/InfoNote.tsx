import type { ReactNode } from 'react';
import { InfoIcon } from '@phosphor-icons/react';
import styles from './InfoNote.module.css';

type InfoNoteProps = {
	children: ReactNode;
	// Follows the text on the same line, e.g. a TextButton.
	action?: ReactNode;
};

export default function InfoNote({ children, action }: InfoNoteProps) {
	return (
		<p className={styles.note}>
			<InfoIcon size={16} weight="regular" aria-hidden="true" className={styles.icon} />
			<span>
				{children}
				{action && <> {action}</>}
			</span>
		</p>
	);
}
