'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';
import styles from './Tooltip.module.css';

type TooltipProps = {
	text: string;
	// Which edge of the anchor the bubble lines up with.
	align?: 'start' | 'end';
	// Layout for the wrapper, which takes the anchor's place in its parent.
	className?: string;
	// Receives the bubble's id for the anchor's aria-describedby.
	children: (describedBy: string) => ReactNode;
};

type AnchorStyle = CSSProperties & { '--tooltip-anchor'?: string };

// Shown on hover and on keyboard focus, which a native title never is — so
// the anchor must stay focusable (aria-disabled, not disabled).
export default function Tooltip({ text, align = 'start', className, children }: TooltipProps) {
	const id = useId();
	const style = { '--tooltip-anchor': `--tooltip-${id.replace(/[^\w-]/g, '')}` } as AnchorStyle;

	return (
		<span className={`${styles.anchor} ${className ?? ''}`} style={style}>
			{children(id)}
			<span id={id} role="tooltip" className={`${styles.bubble} ${align === 'end' ? styles.end : ''}`}>
				{text}
			</span>
		</span>
	);
}
