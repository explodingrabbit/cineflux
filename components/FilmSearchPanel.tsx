'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import useSWR from 'swr';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import type { SearchFilmsResult } from '@/lib/tmdb/search';
import type { PopularFilmsResult } from '@/lib/tmdb/popular';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { MAX_VISIBLE_HISTORY, useFilmHistory } from '@/lib/hooks/useFilmHistory';
import { useScrollEdges } from '@/lib/hooks/useScrollEdges';
import DialogPanel from './DialogPanel';
import FilmRow from './FilmRow';
import Spinner from './Spinner';
import styles from './FilmSearchPanel.module.css';
import { buildFilmPath } from '@/lib/film-routes';
import { useWatchlist } from '@/lib/watchlist';

type SearchMovie = NonNullable<SearchFilmsResult>['results'] extends (infer M)[] | undefined ? M : never;

type FilmSearchPanelProps = {
	variant?: 'modal' | 'inline';
	// Only meaningful for variant="modal".
	isOpen?: boolean;
	onClose?: () => void;
};

const RESULT_LIMIT = 8;
// Below this many history entries, popular films top up the empty-field
// suggestions, so they phase out as the user's own history builds up.
const POPULAR_FILL_HISTORY_THRESHOLD = 3;

const fetchPopularFilms = async (): Promise<PopularFilmsResult> => {
	const res = await fetch('/api/film/popular');
	if (!res.ok) throw new Error('Failed to fetch popular films');
	return res.json();
};

export default function FilmSearchPanel({
	variant = 'modal',
	isOpen = false,
	onClose = () => {},
}: FilmSearchPanelProps) {
	const isModal = variant === 'modal';
	const [query, setQuery] = useState('');
	const [results, setResults] = useState<SearchMovie[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	// Inline variant only — the modal's list always shows while it's open.
	// Driven entirely by the handlers on the inline <section> below.
	const [isListOpen, setIsListOpen] = useState(false);
	// Edge fade on .results hints there's more to scroll to — same mask-image
	// pattern as PathSection's horizontal strip and WatchlistPanel's scroll
	// regions, toggled on scrollTop/scrollHeight instead of scrollLeft/scrollWidth.
	const { ref: resultsRef, atStart: resultsAtStart, atEnd: resultsAtEnd } = useScrollEdges<HTMLDivElement>('y');
	// Safe to call even in the inline variant, which never renders a <dialog>
	// — see useControlledDialog for why its effects just no-op there.
	const { dialogRef, handleBackdropClick } = useControlledDialog(isOpen, onClose);
	const { history, allHistory } = useFilmHistory();
	const { watchStatus } = useWatchlist();

	const trimmedQuery = query.trim();
	// Empty field: just the usual display-capped recents. Once typing,
	// search the *entire* stored trail (not only the handful currently
	// visible on the strip) — a film you viewed a while ago should still be
	// findable here, then re-cap to the same display count so a broad query
	// can't produce a very long dropdown.
	const historySource = trimmedQuery ? allHistory : history;
	// Most-recently-viewed first — the opposite of the strip's oldest-left
	// order, since this is a "recent" suggestions list, not a trail.
	const matchedHistory = [...historySource]
		.filter(entry => !trimmedQuery || entry.title.toLowerCase().includes(trimmedQuery.toLowerCase()))
		.reverse()
		.slice(0, MAX_VISIBLE_HISTORY);
	// A film already surfaced from history shouldn't also show up in the
	// live API results below it.
	const matchedHistoryIds = new Set(matchedHistory.map(entry => entry.id));
	const dedupedResults = results.filter(movie => !matchedHistoryIds.has(movie.id));
	const showPopular = !trimmedQuery && allHistory.length < POPULAR_FILL_HISTORY_THRESHOLD;
	const { data: popularData } = useSWR(showPopular ? 'popular-films' : null, fetchPopularFilms, {
		revalidateOnFocus: false,
		revalidateOnReconnect: false,
	});
	// Fills whatever room the recents leave, so the combined list stays at
	// the same length as a full recents list.
	const popularFilms = showPopular
		? (popularData?.results ?? [])
			.filter(movie => !matchedHistoryIds.has(movie.id))
			.slice(0, MAX_VISIBLE_HISTORY - matchedHistory.length)
		: [];

	// Each time the modal opens: focus the input and drop any leftover query
	// from the last time. The inline variant needs neither — it only ever
	// mounts fresh, and it's left unfocused so the landing page doesn't
	// load with the search already active.
	useEffect(() => {
		if (!isModal || !isOpen) return;
		inputRef.current?.focus();
		setQuery('');
	}, [isModal, isOpen]);

	useEffect(() => {
		if (debounceRef.current) clearTimeout(debounceRef.current);

		const trimmed = query.trim();
		if (!trimmed) {
			setResults([]);
			setError(null);
			setLoading(false);
			return;
		}

		setLoading(true);
		debounceRef.current = setTimeout(async () => {
			try {
				const res = await fetch(`/api/film/search?q=${encodeURIComponent(trimmed)}`);
				if (!res.ok) throw new Error('Failed to search films');
				const data = await res.json();
				setResults((data.results ?? []).slice(0, RESULT_LIMIT));
				setError(null);
			} catch (err) {
				setError(err instanceof Error ? err.message : 'Search failed');
				setResults([]);
			} finally {
				setLoading(false);
			}
		}, 500);

		return () => {
			if (debounceRef.current) clearTimeout(debounceRef.current);
		};
	}, [query]);

	// Up/Down step focus through [input, ...result links], wrapping round
	// through the input. Real focus rather than a highlight, so each result
	// keeps its native link behaviour (Enter follows it). Typing while on a
	// result hands focus back to the input — moved during keydown, so the
	// keystroke itself lands there. Shared by both variants; attached to the
	// input and the list, so the modal's Escape is never involved.
	const handleListKeyDown = (e: KeyboardEvent<HTMLElement>) => {
		const input = inputRef.current;
		if (!input) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			// The inline list is closed after Escape — the first press just
			// reopens it.
			if (!isModal && !isListOpen) {
				setIsListOpen(true);
				return;
			}
			const links = Array.from(resultsRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? []);
			const targets = [input, ...links];
			const current = Math.max(0, targets.indexOf(document.activeElement as HTMLAnchorElement));
			const step = e.key === 'ArrowDown' ? 1 : -1;
			targets[(current + step + targets.length) % targets.length].focus();
			return;
		}
		const isTyping = (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) || e.key === 'Backspace';
		if (isTyping && e.target !== input) input.focus();
	};

	const resultsList = (
		<div
			className={styles.results}
			ref={resultsRef}
			data-at-start={resultsAtStart}
			data-at-end={resultsAtEnd}
			onKeyDown={handleListKeyDown}
		>
			{matchedHistory.length > 0 && (
				<div className={styles.resultSection}>
					<span className={styles.sectionLabel}>Recently viewed</span>
					<ul className={styles.resultList}>
						{matchedHistory.map(entry => (
							<FilmRow
								key={entry.id}
								href={buildFilmPath(entry.id, entry.title ?? '')}
								title={entry.title}
								posterPath={entry.poster_path}
								year={entry.release_date?.slice(0, 4)}
								status={watchStatus(entry.id)}
								onClick={() => dialogRef.current?.close()}
							/>
						))}
					</ul>
				</div>
			)}
			{popularFilms.length > 0 && (
				<div className={styles.resultSection}>
					<span className={styles.sectionLabel}>Popular films</span>
					<ul className={styles.resultList}>
						{popularFilms.map(movie => (
							<FilmRow
								key={movie.id}
								href={buildFilmPath(movie.id, movie.title ?? '')}
								title={movie.title ?? ''}
								posterPath={movie.poster_path}
								year={movie.release_date?.slice(0, 4)}
								status={watchStatus(movie.id)}
								onClick={() => dialogRef.current?.close()}
							/>
						))}
					</ul>
				</div>
			)}
			{trimmedQuery && (
				<div className={styles.resultSection}>
					<span className={styles.sectionLabel}>Search results</span>
					{loading && (
						<p className={styles.status} aria-live="polite">
							<Spinner />
							<span className={styles.srOnly}>Searching…</span>
						</p>
					)}
					{!loading && error && <p className={styles.statusError}>Error: {error}</p>}
					{!loading && !error && dedupedResults.length === 0 && (
						<p className={styles.status}>No films found for &ldquo;{query}&rdquo;</p>
					)}
					{!loading && !error && dedupedResults.length > 0 && (
						<ul className={styles.resultList}>
							{dedupedResults.map(movie => (
								<FilmRow
									key={movie.id}
									href={buildFilmPath(movie.id, movie.title ?? '')}
									title={movie.title ?? ''}
									posterPath={movie.poster_path}
									year={movie.release_date?.slice(0, 4)}
									status={watchStatus(movie.id)}
									onClick={() => dialogRef.current?.close()}
								/>
							))}
						</ul>
					)}
				</div>
			)}
		</div>
	);

	const body = (
		<>
			<div className={styles.inputWrapper}>
				<MagnifyingGlass size={18} weight="bold" className={styles.searchIcon} />
				<input
					ref={inputRef}
					type="text"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					onKeyDown={handleListKeyDown}
					placeholder="Enter film title"
					className={`${styles.input} ${error ? styles.inputError : ''}`}
				/>
				{query && (
					<button
						type="button"
						className={styles.clearButton}
						aria-label="Clear search"
						onClick={() => {
							setQuery('');
							inputRef.current?.focus();
						}}
					>
						<X size={16} weight="bold" />
					</button>
				)}
			</div>
			{isModal
				? resultsList
				: isListOpen && <div className={styles.resultsOverlay}>{resultsList}</div>}
		</>
	);

	if (isModal) {
		return (
			<DialogPanel
				dialogRef={dialogRef}
				onBackdropClick={handleBackdropClick}
				title="Search"
			>
				{body}
			</DialogPanel>
		);
	}

	// The list opens while focus is anywhere in the panel (input, clear
	// button, result links) and closes once it leaves. Escape closes it from
	// anywhere in the panel, returning focus to the input; typing or clicking
	// back into the input reopens it.
	return (
		<section
			className={styles.inlinePanel}
			aria-label="Search films"
			onFocus={() => setIsListOpen(true)}
			onBlur={e => {
				if (!e.currentTarget.contains(e.relatedTarget)) setIsListOpen(false);
			}}
			onClick={() => setIsListOpen(true)}
			onChange={() => setIsListOpen(true)}
			onKeyDown={e => {
				if (e.key !== 'Escape') return;
				inputRef.current?.focus();
				setIsListOpen(false);
			}}
			// Safari doesn't focus a link on click, so the input's blur would
			// carry no relatedTarget and close the list before the click on a
			// result landed. Keeping focus in the input avoids that.
			onMouseDown={e => {
				if (resultsRef.current?.contains(e.target as Node)) e.preventDefault();
			}}
		>
			{body}
		</section>
	);
}
