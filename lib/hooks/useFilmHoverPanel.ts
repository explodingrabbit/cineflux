import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';

export type HoverPanelFilm = { anchorName: string; reason?: string; filmId: number };

export type HoverPanelChangeHandler = (film: HoverPanelFilm | null) => void;

const HIDE_DELAY_MS = 100;

// The film whose hover panel is showing, for a set of cards sharing one panel.
// `onHighlightChange` keeps its identity, so memoised cards can take it.
export function useHoverPanelFilm(): { highlighted: HoverPanelFilm | null; onHighlightChange: HoverPanelChangeHandler } {
	const [highlighted, setHighlighted] = useState<HoverPanelFilm | null>(null);
	const hideTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	const onHighlightChange = useCallback<HoverPanelChangeHandler>(next => {
		if (hideTimeoutRef.current) {
			clearTimeout(hideTimeoutRef.current);
			hideTimeoutRef.current = null;
		}
		if (next) {
			setHighlighted(next);
		} else {
			hideTimeoutRef.current = setTimeout(() => setHighlighted(null), HIDE_DELAY_MS);
		}
	}, []);

	useEffect(() => () => {
		if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
	}, []);

	return { highlighted, onHighlightChange };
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
