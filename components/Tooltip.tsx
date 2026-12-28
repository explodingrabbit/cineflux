'use client';

import { useId, type CSSProperties, type ReactNode } from 'react';
import styles from './Tooltip.module.css';

type TooltipProps = {
	text: string;
	// Which edge of the anchor the bubble lines up with.
	align?: 'start' | 'end';
	// Layout for the wrapper, which takes the anchor's place in its parent.
	className?: string;
	// When given, the bubble shows while it's true, and not on hover or focus
	// unless showOnHover is set too: for a brief confirmation such as "Link
	// copied".
	isShown?: boolean;
	// With isShown, also shows on hover and keyboard focus, e.g. a button's
	// name until a press swaps the text for its outcome.
	showOnHover?: boolean;
	// Receives the bubble's id for the anchor's aria-describedby.
	children: (describedBy: string) => ReactNode;
};

type AnchorStyle = CSSProperties & { '--tooltip-anchor'?: string };

// Shown on hover and on keyboard focus, which a native title never is — so
// the anchor must stay focusable (aria-disabled, not disabled). Or shown only
// when the caller says, with isShown.
export default function Tooltip({ text, align = 'start', className, isShown, showOnHover, children }: TooltipProps) {
	const id = useId();
	const style = { '--tooltip-anchor': `--tooltip-${id.replace(/[^\w-]/g, '')}` } as AnchorStyle;

	return (
		<span className={`${styles.anchor} ${isShown !== undefined ? styles.controlled : ''} ${isShown ? styles.shown : ''} ${showOnHover ? styles.alsoOnHover : ''} ${className ?? ''}`} style={style}>
			{children(id)}
			<span id={id} role="tooltip" className={`${styles.bubble} ${align === 'end' ? styles.end : ''}`}>
				{text}
			</span>
		</span>
	);
}
