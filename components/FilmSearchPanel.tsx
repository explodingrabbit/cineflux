'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import type { SearchFilmsResult } from '@/lib/tmdb/search';
import styles from './FilmSearchPanel.module.css';

type SearchMovie = NonNullable<SearchFilmsResult>['results'] extends (infer M)[] | undefined ? M : never;

type FilmSearchPanelProps = {
	variant?: 'modal' | 'inline';
	// Only meaningful for variant="modal".
	isOpen?: boolean;
	onClose?: () => void;
	topOffset?: number;
};

const RESULT_LIMIT = 8;

const getThumbUrl = (posterPath: string | null | undefined) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w92${posterPath}`;
};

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

	// Native dialogs don't close on backdrop click by default; the standard
	// recipe is a geometry check on the dialog's own click handler, since the
	// ::backdrop click still dispatches with the dialog as the effective target.
	const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
		const rect = dialogRef.current?.getBoundingClientRect();
		if (!rect) return;
		const inside =
			e.clientX >= rect.left && e.clientX <= rect.right &&
			e.clientY >= rect.top && e.clientY <= rect.bottom;
		if (!inside) dialogRef.current?.close();
	};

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
				{loading && <p className={styles.status}>Searching...</p>}
				{!loading && error && <p className={styles.statusError}>Error: {error}</p>}
				{!loading && !error && query.trim() && results.length === 0 && (
					<p className={styles.status}>No films found for &ldquo;{query}&rdquo;</p>
				)}
				{!loading && results.length > 0 && (
					<ul className={styles.resultList}>
						{results.map(movie => (
							<li key={movie.id}>
								<Link
									href={`/film/${movie.id}`}
									className={styles.resultItem}
									onClick={() => dialogRef.current?.close()}
								>
									<Image
										src={getThumbUrl(movie.poster_path)}
										alt={movie.title ?? ''}
										width={40}
										height={60}
										className={styles.resultThumb}
									/>
									<span className={styles.resultTitleGroup}>
										<span className={styles.resultTitle}>{movie.title}</span>
										<span className={styles.resultYear}>{movie.release_date?.slice(0, 4)}</span>
									</span>
								</Link>
							</li>
						))}
					</ul>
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
