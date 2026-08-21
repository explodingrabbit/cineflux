'use client';

import { useCallback, useEffect, useState } from 'react';

export type FilmHistoryEntry = {
	id: number;
	title: string;
	poster_path: string | null;
};

const STORAGE_KEY = 'cineflux:film-history-v1';
const MAX_HISTORY_LENGTH = 20;

const readHistory = (): FilmHistoryEntry[] => {
	try {
		const raw = window.sessionStorage.getItem(STORAGE_KEY);
		const parsed = raw ? JSON.parse(raw) : [];
		return Array.isArray(parsed) ? parsed : [];
	} catch {
		return [];
	}
};

const writeHistory = (entries: FilmHistoryEntry[]) => {
	try {
		window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
	} catch {
		// private mode / quota exceeded — degrade to non-persistent trail
	}
};

export const useFilmHistory = () => {
	const [history, setHistory] = useState<FilmHistoryEntry[]>([]);

	useEffect(() => {
		setHistory(readHistory());
	}, []);

	const addEntry = useCallback((entry: FilmHistoryEntry) => {
		setHistory(prev => {
			const idx = prev.findIndex(e => e.id === entry.id);
			let next = idx === -1 ? [...prev, entry] : [...prev.slice(0, idx), entry];
			if (next.length > MAX_HISTORY_LENGTH) {
				next = next.slice(next.length - MAX_HISTORY_LENGTH);
			}
			writeHistory(next);
			return next;
		});
	}, []);

	return { history, addEntry };
};
