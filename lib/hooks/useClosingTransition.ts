'use client';

import { useEffect, useRef, type RefObject } from 'react';
import { afterAnimations } from '../animations';

/**
 * For an element its caller keeps mounted, while it closes, only until its
 * closing transition has finished: calls `onClosed` then, not if it stops
 * closing first, or unmounts.
 */
export function useClosingTransition(elementRef: RefObject<Element | null>, isClosing: boolean, onClosed?: () => void) {
	const onClosedRef = useRef(onClosed);
	onClosedRef.current = onClosed;

	// A passive effect, so it runs after whatever started the transition in
	// the same commit, such as hiding a popover in a layout effect.
	useEffect(() => {
		const element = elementRef.current;
		if (!element || !isClosing) return;
		let isCurrent = true;
		afterAnimations(element).then(() => {
			if (isCurrent) onClosedRef.current?.();
		});
		return () => {
			isCurrent = false;
		};
	}, [elementRef, isClosing]);
}
