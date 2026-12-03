import type { CSSProperties, ReactNode } from 'react';
import styles from './HoverPanelFrame.module.css';

type HoverPanelFrameProps = {
	// The CSS anchor name of the element the panel opens against.
	anchorName: string | null;
	visible: boolean;
	// `side` opens beside the anchor, `below` under it.
	placement?: 'side' | 'below';
	className?: string;
	children: ReactNode;
};

type AnchorPanelStyle = CSSProperties & { '--active-anchor'?: string };

// A floating panel pinned to an anchored element, shown only to hover-capable
// pointers. Purely visual: it is hidden from assistive tech.
export default function HoverPanelFrame({ anchorName, visible, placement = 'side', className, children }: HoverPanelFrameProps) {
	const style = anchorName ? ({ '--active-anchor': anchorName } as AnchorPanelStyle) : undefined;
	const placementClass = placement === 'below' ? styles.below : styles.side;

	return (
		<div
			className={`${styles.frame} ${placementClass} ${visible ? styles.visible : ''} ${className ?? ''}`}
			style={style}
			aria-hidden="true"
		>
			{children}
		</div>
	);
}
