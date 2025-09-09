'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import styles from './page.module.css';

interface FilmDetails {
	id: number;
	title: string;
	overview: string;
	poster_path: string | null;
	backdrop_path: string | null;
	release_date: string;
	vote_average: number;
	vote_count: number;
	runtime: number;
	genres: Array<{
		id: number;
		name: string;
	}>;
	production_companies: Array<{
		id: number;
		name: string;
		logo_path: string | null;
	}>;
	spoken_languages: Array<{
		english_name: string;
		iso_639_1: string;
		name: string;
	}>;
	status: string;
	tagline: string;
}

interface CastMember {
	id: number;
	name: string;
	character: string;
	profile_path: string | null;
	order: number;
}

interface CrewMember {
	id: number;
	name: string;
	job: string;
	department: string;
	profile_path: string | null;
}

interface Credits {
	cast: CastMember[];
	crew: CrewMember[];
}

interface FilmPath {
	title: string;
	films: Array<{
		title: string;
		release_year: string;
		reason: string;
		id?: number;
		poster_path?: string | null;
		backdrop_path?: string | null;
	}>;
	explanation: string;
}

interface FilmPaths {
	movie: string;
	roadmap: {
		paths: FilmPath[];
	};
}

export default function FilmDetailsPage() {
	const params = useParams();
	const filmId = params.id as string;

	const [film, setFilm] = useState<FilmDetails | null>(null);
	const [credits, setCredits] = useState<Credits | null>(null);
	const [paths, setPaths] = useState<FilmPaths | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);

	useEffect(() => {
		const fetchFilmData = async () => {
			if (!filmId) return;

			setLoading(true);
			setError(null);

			try {
				// Fetch film details, credits, and paths in parallel
				const [filmResponse, creditsResponse, pathsResponse] = await Promise.all([
					fetch(`/api/film/${filmId}`),
					fetch(`/api/film/${filmId}/credits`),
					fetch(`/api/film/${filmId}/paths`)
				]);

				if (!filmResponse.ok) {
					throw new Error('Failed to fetch film details');
				}
				if (!creditsResponse.ok) {
					throw new Error('Failed to fetch film credits');
				}
				if (!pathsResponse.ok) {
					throw new Error('Failed to fetch film paths');
				}

				const filmData = await filmResponse.json();
				const creditsData = await creditsResponse.json();
				const pathsData = await pathsResponse.json();

				setFilm(filmData);
				setCredits(creditsData);
				setPaths(pathsData);
			} catch (err) {
				setError(err instanceof Error ? err.message : 'An error occurred');
			} finally {
				setLoading(false);
			}
		};

		fetchFilmData();
	}, [filmId]);

	const getPosterUrl = (posterPath: string | null) => {
		if (!posterPath) return '/placeholder-movie.svg';
		return `https://image.tmdb.org/t/p/w500${posterPath}`;
	};

	const getBackdropUrl = (backdropPath: string | null) => {
		if (!backdropPath) return null;
		return `https://image.tmdb.org/t/p/w1280${backdropPath}`;
	};

	const getProfileUrl = (profilePath: string | null) => {
		if (!profilePath) return '/placeholder-person.svg';
		return `https://image.tmdb.org/t/p/w185${profilePath}`;
	};

	const getFilmPosterUrl = (posterPath: string | null) => {
		if (!posterPath) return '/placeholder-movie.svg';
		return `https://image.tmdb.org/t/p/w342${posterPath}`;
	};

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
	const topCast = credits?.cast.slice(0, 10) || [];
	const directors = credits?.crew.filter(member => member.job === 'Director') || [];
	const writers = credits?.crew.filter(member =>
		member.job === 'Writer' || member.job === 'Screenplay' || member.job === 'Story'
	) || [];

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
					{film.overview && (
						<section className={styles.overview}>
							<h2>Plot Summary</h2>
							<p>{film.overview}</p>
						</section>
					)}

					{credits && (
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
					)}


					{paths && paths.roadmap && paths.roadmap.paths && paths.roadmap.paths.length > 0 && (
						<section className={styles.paths}>
							<h2>Explore Similar Films</h2>
							<div className={styles.pathsContainer}>
								{paths.roadmap.paths.map((path, index) => (
									<div key={index} className={styles.path}>
										<h3 className={styles.pathTitle}>{path.title}</h3>
										<p className={styles.pathExplanation}>{path.explanation}</p>
										<div className={styles.pathFilmsStrip}>
											{path.films.map((film, filmIndex) => (
												film.id ? (
													<Link
														key={filmIndex}
														href={`/film/${film.id}`}
														target="_blank"
														rel="noopener noreferrer"
														className={styles.pathFilmCard}
													>
														<div className={styles.pathFilmPoster}>
															<Image
																src={getFilmPosterUrl(film.poster_path || null)}
																alt={film.title}
																width={200}
																height={300}
																className={styles.pathFilmImage}
															/>
														</div>
														<div className={styles.pathFilmInfo}>
															<h4 className={styles.pathFilmTitle}>{film.title}</h4>
															<span className={styles.pathFilmYear}>({film.release_year})</span>
															<p className={styles.pathFilmReason}>{film.reason}</p>
														</div>
													</Link>
												) : (
													<div key={filmIndex} className={styles.pathFilmCard}>
														<div className={styles.pathFilmPoster}>
															<Image
																src={getFilmPosterUrl(film.poster_path || null)}
																alt={film.title}
																width={200}
																height={300}
																className={styles.pathFilmImage}
															/>
														</div>
														<div className={styles.pathFilmInfo}>
															<h4 className={styles.pathFilmTitle}>{film.title}</h4>
															<span className={styles.pathFilmYear}>({film.release_year})</span>
															<p className={styles.pathFilmReason}>{film.reason}</p>
														</div>
													</div>
												)
											))}
										</div>
									</div>
								))}
							</div>
						</section>
					)}
				</div>
			</div>
		</div>
	);
}
