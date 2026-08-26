'use client';

import { useCallback, useEffect, useState } from 'react';

export type FilmHistoryEntry = {
	id: number;
	title: string;
	poster_path: string | null;
	release_date: string | null;
};

type FilmHistoryState = {
	entries: FilmHistoryEntry[];
	currentIndex: number;
};

const STORAGE_KEY = 'cineflux:film-history-v2'; // v2: shape changed from a bare array to {entries, currentIndex}
const MAX_HISTORY_LENGTH = 20;
const EMPTY_STATE: FilmHistoryState = { entries: [], currentIndex: -1 };

const readHistory = (): FilmHistoryState => {
	try {
		const raw = window.sessionStorage.getItem(STORAGE_KEY);
		if (!raw) return EMPTY_STATE;
		const parsed = JSON.parse(raw);
		if (!parsed || !Array.isArray(parsed.entries) || typeof parsed.currentIndex !== 'number') {
			return EMPTY_STATE;
		}
		return parsed;
	} catch {
		return EMPTY_STATE;
	}
};

const writeHistory = (state: FilmHistoryState) => {
	try {
		window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
	} catch {
		// private mode / quota exceeded — degrade to non-persistent trail
	}
};

export const useFilmHistory = () => {
	const [state, setState] = useState<FilmHistoryState>(EMPTY_STATE);

	useEffect(() => {
		setState(readHistory());
	}, []);

	const addEntry = useCallback((entry: FilmHistoryEntry) => {
		setState(prev => {
			const existingIdx = prev.entries.findIndex(e => e.id === entry.id);

			let entries: FilmHistoryEntry[];
			let currentIndex: number;

			if (existingIdx !== -1) {
				// Already in the trail — just move the pointer, keep forward entries intact.
				entries = prev.entries;
				currentIndex = existingIdx;
			} else {
				// A genuinely new film — drop only the abandoned branch past the current position.
				entries = [...prev.entries.slice(0, prev.currentIndex + 1), entry];
				currentIndex = entries.length - 1;
				if (entries.length > MAX_HISTORY_LENGTH) {
					const overflow = entries.length - MAX_HISTORY_LENGTH;
					entries = entries.slice(overflow);
					currentIndex -= overflow;
				}
			}

			const next = { entries, currentIndex };
			writeHistory(next);
			return next;
		});
	}, []);

	return { history: state.entries, addEntry };
};
