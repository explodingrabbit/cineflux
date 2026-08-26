'use client';

import styles from './ScrollArrowButton.module.css';

type ScrollArrowButtonProps = {
	direction: 'left' | 'right';
	onClick: () => void;
	visible: boolean;
	label: string;
};

export const ScrollArrowButton = ({ direction, onClick, visible, label }: ScrollArrowButtonProps) => {
	if (!visible) return null;

	return (
		<button
			type="button"
			onClick={onClick}
			aria-label={label}
			className={`${styles.arrow} ${direction === 'left' ? styles.left : styles.right}`}
		>
			{direction === 'left' ? '‹' : '›'}
		</button>
	);
};

export default ScrollArrowButton;
