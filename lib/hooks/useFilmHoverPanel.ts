import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';

export type HoverPanelFilm = { anchorName: string; reason?: string; filmId: number };

export type HoverPanelChangeHandler = (film: HoverPanelFilm | null) => void;

const HIDE_DELAY_MS = 100;

type TimeoutRef = { current: ReturnType<typeof setTimeout> | null };

const clearPendingTimeout = (timeoutRef: TimeoutRef) => {
	if (timeoutRef.current) {
		clearTimeout(timeoutRef.current);
		timeoutRef.current = null;
	}
};

// The film whose hover panel is showing, for a set of cards sharing one panel.
// `onHighlightChange` and `holdOff` keep their identity, so memoised cards can
// take them. `holdOff` hides the panel and keeps a card from reopening it
// until the card is next left or blurred, e.g. when focus is handed back to it.
export function useHoverPanelFilm(): {
	highlighted: HoverPanelFilm | null;
	onHighlightChange: HoverPanelChangeHandler;
	holdOff: (anchorName: string) => void;
} {
	const [highlighted, setHighlighted] = useState<HoverPanelFilm | null>(null);
	const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const heldOffRef = useRef<string | null>(null);

	const onHighlightChange = useCallback<HoverPanelChangeHandler>(next => {
		if (next && next.anchorName === heldOffRef.current) return;
		if (!next) heldOffRef.current = null;
		clearPendingTimeout(hideTimeoutRef);
		if (next) {
			setHighlighted(next);
		} else {
			hideTimeoutRef.current = setTimeout(() => setHighlighted(null), HIDE_DELAY_MS);
		}
	}, []);

	const holdOff = useCallback((anchorName: string) => {
		heldOffRef.current = anchorName;
		clearPendingTimeout(hideTimeoutRef);
		setHighlighted(null);
	}, []);

	useEffect(() => () => clearPendingTimeout(hideTimeoutRef), []);

	return { highlighted, onHighlightChange, holdOff };
}

// A CSS anchor name unique to the calling card.
export const useAnchorName = (): string => `--hp-${useId().replace(/:/g, '')}`;

// Props that make a card the hover panel's anchor and open the panel while the
// card is hovered or has focus. They go on the card itself, since focus events
// bubble in React, so the panel shows for every control inside it alike.
// `anchorName` is for a card that anchors something else too.
export function useHoverPanelTrigger(
	filmId: number,
	reason: string | undefined,
	onHighlightChange: HoverPanelChangeHandler,
	anchorName?: string
): Pick<HTMLAttributes<HTMLElement>, 'style' | 'onMouseEnter' | 'onMouseLeave' | 'onFocus' | 'onBlur'> {
	const ownAnchorName = useAnchorName();
	if (!anchorName) anchorName = ownAnchorName;
	const highlight = () => onHighlightChange({ anchorName, reason, filmId });
	const unhighlight = () => onHighlightChange(null);

	return {
		// The installed CSS typings predate anchor positioning.
		style: { anchorName } as CSSProperties,
		onMouseEnter: highlight,
		onMouseLeave: unhighlight,
		onFocus: highlight,
		onBlur: unhighlight,
	};
}
