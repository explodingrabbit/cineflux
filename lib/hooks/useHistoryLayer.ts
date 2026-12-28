'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { __resetReloadCheckForTests, historyEntryValue, markHistoryEntry, stepBackFromReloadedEntry } from '@/lib/history-entry';

// A layer's entry carries its depth: 1 for a layer over the page, 2 for one
// opened over that, and so on. Back closes the top layer only.
const LAYER_KEY = 'cinefluxLayer';

const asDepth = (value: unknown): number => (typeof value === 'number' && value > 0 ? value : 0);

const depthOf = (entryState: unknown): number => asDepth(historyEntryValue(entryState, LAYER_KEY));

type OpenLayer = {
	// Back has closed it.
	onBack: () => void;
	// Its entry is gone or going, so it mustn't step back off it itself.
	forget: () => void;
};

// How deep the open layers go, as far as this page knows. Kept here rather
// than read from history.state, which only changes once a Back goes through,
// so two layers closing at once don't both step back over the same entry.
let openDepth = 0;
const openLayers = new Map<number, OpenLayer>();

export const hasOpenHistoryLayer = () => openDepth > 0;

// Forgets the layers at `depth` and above, whose entries are gone or going.
const forgetFrom = (depth: number) => {
	for (const [layerDepth, layer] of openLayers) {
		if (layerDepth < depth) continue;
		layer.forget();
		openLayers.delete(layerDepth);
	}
	openDepth = Math.min(openDepth, depth - 1);
};

/**
 * Closes layers to match the entry Back lands on. A layer can't be reopened
 * by Forward or a reload, since what it showed isn't kept, so either steps
 * back off its entry instead. Mount once.
 */
export function useHistoryLayers() {
	useEffect(() => {
		stepBackFromReloadedEntry(LAYER_KEY, asDepth);

		const onPopState = (event: PopStateEvent) => {
			const depth = depthOf(event.state);
			if (depth > openDepth) {
				window.history.go(openDepth - depth);
				return;
			}
			const closing = [...openLayers].filter(([layerDepth]) => layerDepth > depth);
			forgetFrom(depth + 1);
			for (const [, layer] of closing) layer.onBack();
		};
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	}, []);
}

/**
 * Gives an overlay, while `isOpen` and `hasEntry`, a history entry with the
 * page's URL of its own, so Back closes it, calling `onBack`, rather than
 * leaving the page. Closing it any other way, or unmounting it, steps back
 * off its entry and those of any layers opened over it. `hasEntry` is read
 * when it opens.
 *
 * A link followed from inside it would race that step back, so it should
 * replace the entry instead: pass `replace` to it and call `release` from
 * its click, before the overlay closes.
 */
export function useHistoryLayer(isOpen: boolean, onBack: () => void, hasEntry: boolean) {
	// This layer's depth while it has an entry to step back off, else 0.
	const depthRef = useRef(0);
	const [isEntryOpen, setIsEntryOpen] = useState(false);
	const onBackRef = useRef(onBack);
	onBackRef.current = onBack;
	const hasEntryRef = useRef(hasEntry);
	hasEntryRef.current = hasEntry;
	const pendingStepBack = useRef<ReturnType<typeof setTimeout>>(undefined);

	useEffect(() => {
		if (!isOpen || !hasEntryRef.current) return;
		// Remounted straight after a cleanup, as React's development checks
		// do: the entry is still there, and stepping back off it would race
		// a second push.
		if (pendingStepBack.current !== undefined && depthRef.current) {
			clearTimeout(pendingStepBack.current);
			pendingStepBack.current = undefined;
		} else {
			const depth = openDepth + 1;
			markHistoryEntry(LAYER_KEY, depth, 'pushState');
			openDepth = depth;
			depthRef.current = depth;
			setIsEntryOpen(true);
			openLayers.set(depth, {
				onBack: () => onBackRef.current(),
				forget: () => {
					depthRef.current = 0;
					setIsEntryOpen(false);
				},
			});
		}
		const depth = depthRef.current;

		return () => {
			pendingStepBack.current = setTimeout(() => {
				pendingStepBack.current = undefined;
				if (depthRef.current !== depth) return;
				const steps = openDepth - depth + 1;
				forgetFrom(depth);
				window.history.go(-steps);
			});
		};
	}, [isOpen]);

	const release = useCallback(() => {
		if (depthRef.current) forgetFrom(depthRef.current);
	}, []);

	return { replace: isEntryOpen, release };
}

export const __resetHistoryLayersForTests = () => {
	openDepth = 0;
	openLayers.clear();
	__resetReloadCheckForTests(LAYER_KEY);
};
