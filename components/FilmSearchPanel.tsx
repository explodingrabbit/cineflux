'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import type { SearchFilmsResult } from '@/lib/tmdb/search';
import styles from './FilmSearchPanel.module.css';

type SearchMovie = NonNullable<SearchFilmsResult>['results'] extends (infer M)[] | undefined ? M : never;

type FilmSearchPanelProps = {
	onNavigate: () => void;
};

const RESULT_LIMIT = 8;

const getThumbUrl = (posterPath: string | null | undefined) => {
	if (!posterPath) return '/placeholder-movie.svg';
	return `https://image.tmdb.org/t/p/w92${posterPath}`;
};

export default function FilmSearchPanel({ onNavigate }: FilmSearchPanelProps) {
	const [query, setQuery] = useState('');
	const [results, setResults] = useState<SearchMovie[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const inputRef = useRef<HTMLInputElement>(null);

	useEffect(() => {
		inputRef.current?.focus();
	}, []);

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

	return (
		<div className={styles.panel} role="dialog" aria-modal="true" aria-label="Search films">
			<input
				ref={inputRef}
				type="text"
				value={query}
				onChange={(e) => setQuery(e.target.value)}
				placeholder="Search for a film..."
				className={styles.input}
			/>
			<div className={styles.results}>
				{loading && <p className={styles.status}>Searching...</p>}
				{!loading && error && <p className={styles.status}>Error: {error}</p>}
				{!loading && !error && query.trim() && results.length === 0 && (
					<p className={styles.status}>No films found for &ldquo;{query}&rdquo;</p>
				)}
				{!loading && results.length > 0 && (
					<ul className={styles.resultList}>
						{results.map(movie => (
							<li key={movie.id}>
								<Link href={`/film/${movie.id}`} className={styles.resultItem} onClick={onNavigate}>
									<Image
										src={getThumbUrl(movie.poster_path)}
										alt={movie.title ?? ''}
										width={40}
										height={60}
										className={styles.resultThumb}
									/>
									<span className={styles.resultTitle}>{movie.title}</span>
									<span className={styles.resultYear}>{movie.release_date?.slice(0, 4)}</span>
								</Link>
							</li>
						))}
					</ul>
				)}
			</div>
		</div>
	);
}
