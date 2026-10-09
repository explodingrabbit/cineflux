'use client';

import type { ReactNode } from 'react';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import ScrollArrowButton from './ScrollArrowButton';
import styles from './HorizontalScrollRow.module.css';

type HorizontalScrollRowProps = {
	children: ReactNode;
	className: string;
	smallArrows?: boolean;
};

export const HorizontalScrollRow = ({ children, className, smallArrows }: HorizontalScrollRowProps) => {
	const { ref, atStart, atEnd, scrollByPage } = useScrollEdges<HTMLDivElement>();

	return (
		<div className={styles.wrapper}>
			<ScrollArrowButton
				direction="left"
				visible={!atStart}
				onClick={() => scrollByPage('left')}
				label="Scroll left"
				small={smallArrows}
			/>
			<div ref={ref} className={className} data-at-start={atStart} data-at-end={atEnd}>
				{children}
			</div>
			<ScrollArrowButton
				direction="right"
				visible={!atEnd}
				onClick={() => scrollByPage('right')}
				label="Scroll right"
				small={smallArrows}
			/>
		</div>
	);
};

export default HorizontalScrollRow;
