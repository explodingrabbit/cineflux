'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { CircleNotch, MagnifyingGlass, X } from '@phosphor-icons/react';
import type { SearchFilmsResult } from '@/lib/tmdb/search';
import { buildFilmPath } from '@/lib/film-routes';
import { useLightDismissDialog } from '@/lib/hooks/useLightDismissDialog';
import { MAX_VISIBLE_HISTORY, useFilmHistory } from '@/lib/hooks/useFilmHistory';
import styles from './FilmSearchPanel.module.css';

type SearchMovie = NonNullable<SearchFilmsResult>['results'] extends (infer M)[] | undefined ? M : never;

const getThumbUrl = (posterPath: string | null | undefined) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w92${posterPath}`;
};

type ResultTileProps = {
	id: number;
	title: string;
	posterPath: string | null | undefined;
	releaseDate: string | null | undefined;
	onNavigate: () => void;
};

const ResultTile = ({ id, title, posterPath, releaseDate, onNavigate }: ResultTileProps) => (
	<li>
		<Link href={buildFilmPath(id, title)} className={styles.resultItem} onClick={onNavigate}>
			<Image
				src={getThumbUrl(posterPath)}
				alt={title}
				width={40}
				height={60}
				className={styles.resultThumb}
			/>
			<span className={styles.resultTitleGroup}>
				<span className={styles.resultTitle}>{title}</span>
				<span className={styles.resultYear}>{releaseDate?.slice(0, 4)}</span>
			</span>
		</Link>
	</li>
);

type FilmSearchPanelProps = {
	variant?: 'modal' | 'inline';
	// Only meaningful for variant="modal".
	isOpen?: boolean;
	onClose?: () => void;
	topOffset?: number;
};

const RESULT_LIMIT = 8;

export default function FilmSearchPanel({
	variant = 'modal',
	isOpen = false,
	onClose = () => {},
	topOffset = 0,
}: FilmSearchPanelProps) {
	const isModal = variant === 'modal';
	const [query, setQuery] = useState('');
	const [results, setResults] = useState<SearchMovie[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);
	const dialogRef = useRef<HTMLDialogElement>(null);
	const handleBackdropClick = useLightDismissDialog(dialogRef);
	const { history, allHistory } = useFilmHistory();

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

	// Drive the native dialog imperatively — showModal()/close() are the only way
	// to get real modal behavior (top-layer + ::backdrop + focus containment);
	// the `open` attribute alone would open it non-modally.
	useEffect(() => {
		if (!isModal) return;
		const dialog = dialogRef.current;
		if (!dialog) return;
		if (isOpen && !dialog.open) dialog.showModal();
		if (!isOpen && dialog.open) dialog.close();
	}, [isModal, isOpen]);

	// The dialog's native `close` event is the single source of truth for
	// "this closed" — fired by Escape, our own outside-click handler below,
	// or a result being clicked — so it's what syncs isSearchOpen back in the parent.
	useEffect(() => {
		if (!isModal) return;
		const dialog = dialogRef.current;
		if (!dialog) return;
		const handleClose = () => onClose();
		dialog.addEventListener('close', handleClose);
		return () => dialog.removeEventListener('close', handleClose);
	}, [isModal, onClose]);

	useEffect(() => {
		if (!isModal || isOpen) inputRef.current?.focus();
	}, [isModal, isOpen]);

	// Reset any leftover query from a previous time the modal was opened —
	// the inline variant doesn't need this since it only ever mounts fresh.
	useEffect(() => {
		if (isModal && isOpen) setQuery('');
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

	const body = (
		<>
			<div className={styles.inputWrapper}>
				<MagnifyingGlass size={18} weight="bold" className={styles.searchIcon} />
				<input
					ref={inputRef}
					type="text"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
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
			<div className={styles.results}>
				{matchedHistory.length > 0 && (
					<div className={styles.resultSection}>
						<span className={styles.sectionLabel}>Recently viewed</span>
						<ul className={styles.resultList}>
							{matchedHistory.map(entry => (
								<ResultTile
									key={entry.id}
									id={entry.id}
									title={entry.title}
									posterPath={entry.poster_path}
									releaseDate={entry.release_date}
									onNavigate={() => dialogRef.current?.close()}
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
								<CircleNotch size={16} weight="bold" className={styles.spinner} aria-hidden="true" />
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
									<ResultTile
										key={movie.id}
										id={movie.id!}
										title={movie.title ?? ''}
										posterPath={movie.poster_path}
										releaseDate={movie.release_date}
										onNavigate={() => dialogRef.current?.close()}
									/>
								))}
							</ul>
						)}
					</div>
				)}
			</div>
		</>
	);

	if (isModal) {
		return (
			<dialog
				ref={dialogRef}
				className={styles.panel}
				style={{ top: topOffset }}
				aria-label="Search films"
				onClick={handleBackdropClick}
			>
				{body}
			</dialog>
		);
	}

	return (
		<section className={styles.inlinePanel} aria-label="Search films">
			{body}
		</section>
	);
}
