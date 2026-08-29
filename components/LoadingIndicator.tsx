import styles from './LoadingIndicator.module.css';

type LoadingIndicatorProps = {
	message?: string;
};

export const LoadingIndicator = ({ message }: LoadingIndicatorProps) => {
	return (
		<div className={styles.loadingIndicator}>
			<div className={styles.spinner} />
			{message && <p>{message}</p>}
		</div>
	);
};

export default LoadingIndicator;
