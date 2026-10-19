import styles from './CountPill.module.css';

type CountPillProps = {
	count: number;
	isActive?: boolean;
};

export default function CountPill({ count, isActive }: CountPillProps) {
	return <span className={`${styles.pill} ${isActive ? styles.active : ''}`}>{count}</span>;
}
