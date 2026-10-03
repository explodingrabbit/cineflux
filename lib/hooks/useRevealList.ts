'use client';

import { useState } from 'react';

/**
 * Powers a "+N more" reveal: `items` capped to `initialCount` by default,
 * expanding by `step` more per `reveal()` call (default `Infinity`, i.e. the
 * rest all at once, with no re-collapsing). Starts already expanded if a
 * currently-selected item would otherwise land past the cap — a selected
 * chip should never be invisible behind "+N more" with no sign it's active.
 * Checked only once, on mount: after that, revealing is one-way, not
 * something that should collapse again as picks change.
 *
 * Shared by GenreFilterPanel and ProviderFilterPanel's per-group reveal
 * (both one-shot, the default `step`), which otherwise hand-rolled the
 * identical state, and by the landing page's watchlist results grid, which
 * reveals in fixed batches instead.
 */
export function useRevealList<T>(items: T[], isSelected: (item: T) => boolean, initialCount: number, step: number = Infinity) {
	const [count, setCount] = useState(() => (items.slice(initialCount).some(isSelected) ? items.length : initialCount));

	return {
		visible: items.slice(0, count),
		// Clamped at 0 once every item is visible — lets a caller render a
		// "+N more"/"show more" control unconditionally off this alone, with
		// no separate "is there even an overflow" check of its own.
		hiddenCount: Math.max(0, items.length - count),
		reveal: () => setCount(c => Math.min(items.length, c + step)),
	};
}
