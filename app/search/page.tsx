'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import styles from './page.module.css';

interface Movie {
	id: number;
	title: string;
	overview: string;
	poster_path: string | null;
	release_date: string;
	vote_average: number;
}

interface SearchResponse {
	results: Movie[];
	total_results: number;
	total_pages: number;
	page: number;
}

export default function SearchPage() {
	const [query, setQuery] = useState('');
	const [results, setResults] = useState<Movie[]>([]);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [hasSearched, setHasSearched] = useState(false);

	const handleSearch = async (searchQuery: string) => {
		if (!searchQuery.trim()) {
			setResults([]);
			setHasSearched(false);
			return;
		}

		setLoading(true);
		setError(null);
		setHasSearched(true);

		try {
			const response = await fetch(`/api/film/search?q=${encodeURIComponent(searchQuery)}`);
			if (!response.ok) {
				throw new Error('Failed to search films');
			}
			const data: SearchResponse = await response.json();
			setResults(data.results || []);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'An error occurred');
			setResults([]);
		} finally {
			setLoading(false);
		}
	};

	const handleSubmit = (e: React.FormEvent) => {
		e.preventDefault();
		handleSearch(query);
	};

	const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		const value = e.target.value;
		setQuery(value);
		
		// Debounced search - search after user stops typing for 500ms
		clearTimeout((window as unknown as { searchTimeout?: NodeJS.Timeout }).searchTimeout);
		(window as unknown as { searchTimeout?: NodeJS.Timeout }).searchTimeout = setTimeout(() => {
			handleSearch(value);
		}, 500);
	};

	const formatDate = (dateString: string) => {
		return new Date(dateString).getFullYear().toString();
	};

	const getPosterUrl = (posterPath: string | null) => {
		if (!posterPath) return '/placeholder-movie.svg';
		return `https://image.tmdb.org/t/p/w500${posterPath}`;
	};

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				<div className={styles.header}>
					<h1 className={styles.title}>Search Films</h1>
					<p className={styles.subtitle}>Discover your next favorite movie</p>
				</div>

				<form onSubmit={handleSubmit} className={styles.searchForm}>
					<div className={styles.searchContainer}>
						<input
							type="text"
							value={query}
							onChange={handleInputChange}
							placeholder="Search for movies..."
							className={styles.searchInput}
						/>
						<button type="submit" className={styles.searchButton} disabled={loading}>
							{loading ? 'Searching...' : 'Search'}
						</button>
					</div>
				</form>

				{error && (
					<div className={styles.error}>
						<p>Error: {error}</p>
					</div>
				)}

				{hasSearched && !loading && results.length === 0 && !error && (
					<div className={styles.noResults}>
						<p>No movies found for &ldquo;{query}&rdquo;</p>
					</div>
				)}

				{results.length > 0 && (
					<div className={styles.results}>
						<h2 className={styles.resultsTitle}>
							{results.length} movie{results.length !== 1 ? 's' : ''} found
						</h2>
						<div className={styles.movieGrid}>
							{results.map((movie) => (
								<Link key={movie.id} href={`/film/${movie.id}`} className={styles.movieCard}>
									<div className={styles.posterContainer}>
										<Image
											src={getPosterUrl(movie.poster_path)}
											alt={movie.title}
											width={300}
											height={450}
											className={styles.poster}
										/>
									</div>
									<div className={styles.movieInfo}>
										<h3 className={styles.movieTitle}>{movie.title}</h3>
										<div className={styles.movieMeta}>
											<span className={styles.releaseDate}>
												{formatDate(movie.release_date)}
											</span>
											<span className={styles.rating}>
												⭐ {movie.vote_average.toFixed(1)}
											</span>
										</div>
										<p className={styles.overview}>
											{movie.overview.length > 150
												? `${movie.overview.substring(0, 150)}...`
												: movie.overview}
										</p>
									</div>
								</Link>
							))}
						</div>
					</div>
				)}
			</main>
		</div>
	);
}
