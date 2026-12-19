import styles from './LiveAnnouncement.module.css';

// Read out politely by screen readers whenever it changes; never shown.
export default function LiveAnnouncement({ message }: { message: string }) {
	return <span className={styles.announcement} aria-live="polite">{message}</span>;
}
