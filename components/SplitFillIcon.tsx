import type { Icon } from '@phosphor-icons/react';
import styles from './SplitFillIcon.module.css';

type SplitFillIconProps = {
	icon: Icon;
	fill: 'half' | 'full';
	size: number;
};

export default function SplitFillIcon({ icon: IconComponent, fill, size }: SplitFillIconProps) {
	return (
		<span className={styles.icon} style={{ width: size, height: size }} aria-hidden="true">
			<IconComponent className={styles.track} size={size} weight="bold" />
			{fill !== 'half' && (
				<IconComponent className={styles.fill} size={size} weight="fill" />
			)}
		</span>
	);
}
