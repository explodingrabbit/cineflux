'use client';

import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import styles from './ScrollArrowButton.module.css';

type ScrollArrowButtonProps = {
	direction: 'left' | 'right';
	onClick: () => void;
	visible: boolean;
	label: string;
	small?: boolean;
};

export const ScrollArrowButton = ({ direction, onClick, visible, label, small = false }: ScrollArrowButtonProps) => {
	if (!visible) return null;

	const iconSize = small ? 16 : 24;

	return (
		<button
			type="button"
			onClick={onClick}
			aria-label={label}
			className={`${styles.arrow} ${direction === 'left' ? styles.left : styles.right} ${small ? styles.small : ''}`}
		>
			{direction === 'left'
				? <CaretLeft size={iconSize} weight="bold" />
				: <CaretRight size={iconSize} weight="bold" />}
		</button>
	);
};

export default ScrollArrowButton;
