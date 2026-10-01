'use client';

import { useState } from 'react';

/**
 * Powers a "+N more" reveal: `items` capped to `visibleCount` by default,
 * with a one-way expand (no re-collapsing) to show the rest. Starts already
 * expanded if a currently-selected item would otherwise land past the cap —
 * a selected chip should never be invisible behind "+N more" with no sign
 * it's active. Checked only once, on mount: after that, "+N more" is a
 * one-way reveal, not something that should collapse again as picks change.
 *
 * Shared by GenreFilterPanel and ProviderFilterPanel's per-group reveal,
 * which otherwise hand-rolled the identical state.
 */
export function useRevealList<T>(items: T[], isSelected: (item: T) => boolean, visibleCount: number) {
	const [showAll, setShowAll] = useState(() => items.slice(visibleCount).some(isSelected));

	return {
		visible: showAll ? items : items.slice(0, visibleCount),
		// 0 once expanded or once the list already fits within visibleCount —
		// lets a caller render a "+N more" control unconditionally off this
		// alone, with no separate `!showAll` (or "is there even an overflow")
		// check of its own.
		hiddenCount: showAll ? 0 : Math.max(0, items.length - visibleCount),
		reveal: () => setShowAll(true),
	};
}
