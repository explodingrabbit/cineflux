import Button from './Button';
import styles from './LoadMoreFooter.module.css';

type LoadMoreFooterProps = {
	summary: string;
	actionLabel: string;
	onAction: () => void;
};

// A muted progress line with a button to reveal the next page, under a
// paginated list.
export default function LoadMoreFooter({ summary, actionLabel, onAction }: LoadMoreFooterProps) {
	return (
		<div className={styles.footer}>
			<p className={styles.summary}>{summary}</p>
			<Button size="sm" onClick={onAction}>{actionLabel}</Button>
		</div>
	);
}
