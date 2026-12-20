import styles from './CountBadge.module.css';

type CountBadgeProps = {
	count: number;
	className?: string;
};

// Renders nothing at 0. The caller positions it, usually over an icon's corner.
export default function CountBadge({ count, className }: CountBadgeProps) {
	if (count <= 0) return null;
	return <span className={`${styles.badge} ${className ?? ''}`}>{count}</span>;
}
