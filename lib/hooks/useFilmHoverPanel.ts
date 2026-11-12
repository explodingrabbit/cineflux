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

// Props that make a card the hover panel's anchor and open the panel while the
// card is hovered or has focus. They go on the card itself, since focus events
// bubble in React, so the panel shows for every control inside it alike.
export function useHoverPanelTrigger(
	filmId: number,
	reason: string | undefined,
	onHighlightChange: HoverPanelChangeHandler
): Pick<HTMLAttributes<HTMLElement>, 'style' | 'onMouseEnter' | 'onMouseLeave' | 'onFocus' | 'onBlur'> {
	const anchorName = `--hp-${useId().replace(/:/g, '')}`;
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
