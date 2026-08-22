'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './page.module.css';
import type {
	FilmPaths 
} from '@/app/api/film/[id]/paths/route';
import type { FilmDetails } from '@/app/api/film/[id]/route';
import type { Credits } from '@/app/api/film/[id]/credits/route';
import EnhancedPathFilmCard from '@/components/EnhancedPathFilmCard';
import { readCachedFilmPaths, writeCachedFilmPaths } from '@/lib/film-paths-cache';

export default function FilmDetailsPage() {
	const params = useParams();
	const filmId = params.id as string;

	const [film, setFilm] = useState<FilmDetails | null>(null);
	const [/* credits */, setCredits] = useState<Credits | null>(null);
	const [paths, setPaths] = useState<FilmPaths | null>(null);
	const [loading, setLoading] = useState(true);
	const [pathsLoading, setPathsLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [pathsError, setPathsError] = useState<string | null>(null);

	useEffect(() => {
		const fetchFilmData = async () => {
			if (!filmId) return;

			setLoading(true);
			setError(null);

			try {
				// Fetch film details, credits, and paths in parallel
				const [filmResponse, creditsResponse] = await Promise.all([
					fetch(`/api/film/${filmId}`),
					fetch(`/api/film/${filmId}/credits`)
				]);

				if (!filmResponse.ok) {
					throw new Error('Failed to fetch film details');
				}
				if (!creditsResponse.ok) {
					throw new Error('Failed to fetch film credits');
				}
				const filmData: FilmDetails = await filmResponse.json();
				const creditsData: Credits = await creditsResponse.json();

				setFilm(filmData);
				setCredits(creditsData);
			} catch (err) {
				setError(err instanceof Error ? err.message : 'An error occurred');
			} finally {
				setLoading(false);
			}
		};

		fetchFilmData();
	}, [filmId]);

	useEffect(() => {
		const fetchPaths = async () => {
			if (!filmId) return;

			setPathsLoading(true);
			setPathsError(null);

			const cached = readCachedFilmPaths(filmId);
			if (cached) {
				setPaths(cached);
				setPathsLoading(false);
				return;
			}

			setPaths(null);
			try {
				const response = await fetch(`/api/film/${filmId}/paths`);

				if (!response.ok) {
					throw new Error('Failed to fetch film paths');
				}

				const data: FilmPaths = await response.json();
				setPaths(data);
				writeCachedFilmPaths(filmId, data);
			} catch (err) {
				setPathsError(err instanceof Error ? err.message : 'Unable to load similar films right now.');
			} finally {
				setPathsLoading(false);
			}
		};

		fetchPaths();
	}, [filmId]);

	const getPosterUrl = (posterPath: string | null) => {
		if (!posterPath) return '/placeholder-movie.svg';
		return `https://image.tmdb.org/t/p/w500${posterPath}`;
	};

	const getBackdropUrl = (backdropPath: string | null) => {
		if (!backdropPath) return null;
		return `https://image.tmdb.org/t/p/w1280${backdropPath}`;
	};

	/* const getProfileUrl = (profilePath: string | null) => {
		if (!profilePath) return '/placeholder-person.svg';
		return `https://image.tmdb.org/t/p/w185${profilePath}`;
	}; */


	const formatDate = (dateString: string) => {
		return new Date(dateString).toLocaleDateString('en-US', {
			year: 'numeric',
			month: 'long',
			day: 'numeric'
		});
	};

	const formatRuntime = (minutes: number) => {
		const hours = Math.floor(minutes / 60);
		const mins = minutes % 60;
		return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
	};

	if (loading) {
		return (
			<div className={styles.page}>
				<div className={styles.loading}>
					<p>Loading film details...</p>
				</div>
			</div>
		);
	}

	if (error) {
		return (
			<div className={styles.page}>
				<div className={styles.error}>
					<p>Error: {error}</p>
					<Link href="/search" className={styles.backLink}>
						← Back to Search
					</Link>
				</div>
			</div>
		);
	}

	if (!film) {
		return (
			<div className={styles.page}>
				<div className={styles.error}>
					<p>Film not found</p>
					<Link href="/search" className={styles.backLink}>
						← Back to Search
					</Link>
				</div>
			</div>
		);
	}

	const backdropUrl = getBackdropUrl(film.backdrop_path);
	/* const topCast = credits?.cast.slice(0, 10) || [];
	const directors = credits?.crew.filter(member => member.job === 'Director') || [];
	const writers = credits?.crew.filter(member =>
		member.job === 'Writer' || member.job === 'Screenplay' || member.job === 'Story'
	) || []; */

	return (
		<div className={styles.page}>
			{backdropUrl && (
				<div className={styles.backdrop}>
					<Image
						src={backdropUrl}
						alt={film.title}
						fill
						className={styles.backdropImage}
						priority
					/>
					<div className={styles.backdropOverlay} />
				</div>
			)}

			<div className={styles.content}>
				<Link href="/search" className={styles.backLink}>
					← Back to Search
				</Link>

				<div className={styles.filmHeader}>
					<div className={styles.posterContainer}>
						<Image
							src={getPosterUrl(film.poster_path)}
							alt={film.title}
							width={300}
							height={450}
							className={styles.poster}
						/>
					</div>

					<div className={styles.filmInfo}>
						<h1 className={styles.title}>{film.title}</h1>

						{film.tagline && (
							<p className={styles.tagline}>{film.tagline}</p>
						)}

						<div className={styles.metaInfo}>
							<div className={styles.rating}>
								<span className={styles.ratingValue}>
									⭐ {film.vote_average.toFixed(1)}
								</span>
								<span className={styles.ratingCount}>
									({film.vote_count.toLocaleString()} votes)
								</span>
							</div>

							<div className={styles.details}>
								{film.release_date && (
									<span className={styles.releaseDate}>
										{formatDate(film.release_date)}
									</span>
								)}

								{film.runtime > 0 && (
									<span className={styles.runtime}>
										{formatRuntime(film.runtime)}
									</span>
								)}

								{film.status && (
									<span className={styles.status}>
										{film.status}
									</span>
								)}
							</div>

							{film.genres && film.genres.length > 0 && (
								<div className={styles.genres}>
									{film.genres.map(genre => (
										<span key={genre.id} className={styles.genre}>
											{genre.name}
										</span>
									))}
								</div>
							)}
						</div>
					</div>
				</div>

				<div className={styles.filmContent}>
					{/* {film.overview && (
						<section className={styles.overview}>
							<h2>Plot Summary</h2>
							<p>{film.overview}</p>
						</section>
					)} */}

					{/* {credits && (
						<div className={styles.credits}>
							{topCast.length > 0 && (
								<section className={styles.cast}>
									<h2>Cast</h2>
									<div className={styles.castStrip}>
										{topCast.map(member => (
											<div key={member.id} className={styles.castMember}>
												<div className={styles.castPhoto}>
													<Image
														src={getProfileUrl(member.profile_path)}
														alt={member.name}
														width={100}
														height={150}
														className={styles.profileImage}
													/>
												</div>
												<div className={styles.castInfo}>
													<h3 className={styles.castName}>{member.name}</h3>
													<p className={styles.castCharacter}>{member.character}</p>
												</div>
											</div>
										))}
									</div>
								</section>
							)}

							{(directors.length > 0 || writers.length > 0) && (
								<section className={styles.crew}>
									<h2>Crew</h2>
									<div className={styles.crewList}>
										{directors.length > 0 && (
											<div className={styles.crewGroup}>
												<h3>Director{directors.length > 1 ? 's' : ''}</h3>
												<p>{directors.map(d => d.name).join(', ')}</p>
											</div>
										)}

										{writers.length > 0 && (
											<div className={styles.crewGroup}>
												<h3>Writer{writers.length > 1 ? 's' : ''}</h3>
												<p>{writers.map(w => w.name).join(', ')}</p>
											</div>
										)}
									</div>
								</section>
							)}
						</div>
					)} */}


					<section className={styles.paths}>
						<h2>Explore Similar Films</h2>

						{pathsLoading && (
							<div className={styles.pathsStatus}>
								<div className={styles.pathsSpinner} />
								<p>Finding the perfect film paths...</p>
							</div>
						)}

						{!pathsLoading && pathsError && (
							<div className={styles.pathsStatus}>
								<p className={styles.pathsError}>{pathsError}</p>
							</div>
						)}

						{!pathsLoading && !pathsError && paths && paths.roadmap && paths.roadmap.paths && paths.roadmap.paths.length > 0 && (
							<div className={styles.pathsContainer}>
								{paths.roadmap.paths.map((path, index) => (
									<div key={index} className={styles.path}>
										<h3 className={styles.pathTitle}>{path.title}</h3>
										<p className={styles.pathExplanation}>{path.explanation}</p>
										<div className={styles.pathFilmsStrip}>
											{path.films.map((film, filmIndex) => (
												<EnhancedPathFilmCard
													key={filmIndex}
													film={film}
												/>
											))}
										</div>
									</div>
								))}
							</div>
						)}
					</section>
				</div>
			</div>
		</div>
	);
}
