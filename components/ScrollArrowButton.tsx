'use client';

import { CaretLeft, CaretRight } from '@phosphor-icons/react';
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
			{direction === 'left'
				? <CaretLeft size={24} weight="bold" />
				: <CaretRight size={24} weight="bold" />}
		</button>
	);
};

export default ScrollArrowButton;
