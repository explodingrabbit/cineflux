import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { FilmDetails as TmdbFilmDetails } from '@/lib/tmdb/film';
import FilmDetails from './FilmDetails';

afterEach(cleanup);

const DETAILS = {
	id: 593,
	title: 'Solaris',
	overview: 'A psychologist is sent to a space station.',
	tagline: '',
	poster_path: null,
	release_date: '1972-03-20',
	vote_average: 7.7,
	vote_count: 1982,
	runtime: 167,
	genres: [{ id: 18, name: 'Drama' }],
	imdb_id: 'tt0069293',
	wikidata_id: null,
} as unknown as TmdbFilmDetails;

const renderDetails = (props: Partial<Parameters<typeof FilmDetails>[0]> = {}) =>
	render(
		<FilmDetails
			title="Solaris"
			year={1972}
			details={DETAILS}
			directors={['Andrei Tarkovsky']}
			tone={null}
			watchProviders={null}
			status={undefined}
			onStatusChange={() => {}}
			poster={<div data-testid="poster" />}
			{...props}
		/>
	);

describe('FilmDetails', () => {
	it('shows the film\'s poster, title, director, facts, synopsis, watch buttons and links', () => {
		renderDetails();

		expect(screen.getByTestId('poster')).toBeTruthy();
		expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('Solaris');
		expect(screen.getByText(/Andrei Tarkovsky/)).toBeTruthy();
		expect(screen.getByText('2h 47m')).toBeTruthy();
		expect(screen.getByText('Drama')).toBeTruthy();
		expect(screen.getByText(/A psychologist is sent/)).toBeTruthy();
		expect(screen.getByRole('button', { name: /Add to watchlist/ })).toBeTruthy();
		expect(screen.getAllByRole('link', { name: /IMDb/ }).length).toBeGreaterThan(0);
	});

	it('puts what it\'s given in its optional places, as the heading level asked for', () => {
		renderDetails({
			titleAs: 'h2',
			titleAside: <button type="button">Share</button>,
			beforeSynopsis: <p>Why this film</p>,
			extraAction: <button type="button">Upvote</button>,
			end: <button type="button">More like this</button>,
		});

		expect(screen.getByRole('heading', { level: 2 })).toBeTruthy();
		for (const text of ['Share', 'Why this film', 'Upvote', 'More like this']) expect(screen.getByText(text)).toBeTruthy();
	});

	it.each([
		[undefined, 'Add to watchlist', 'false', 'Mark watched', 'false'],
		['toWatch', 'On watchlist', 'true', 'Mark watched', 'false'],
		['watched', 'Add to watchlist', 'false', 'Watched', 'true'],
	] as const)('with status %s, labels and presses its buttons to match', (status, queuedLabel, queuedPressed, watchedLabel, watchedPressed) => {
		renderDetails({ status });
		const buttons = within(screen.getByRole('group', { name: 'Your watchlist and watched status' })).getAllByRole('button');

		expect(buttons.map(button => button.textContent)).toEqual([queuedLabel, watchedLabel]);
		expect(screen.getByRole('button', { name: queuedLabel }).getAttribute('aria-pressed')).toBe(queuedPressed);
		expect(screen.getByRole('button', { name: watchedLabel }).getAttribute('aria-pressed')).toBe(watchedPressed);
	});

	it('puts the extra action at the end of the bar', () => {
		renderDetails({ extraAction: <button type="button">Upvote</button> });
		const buttons = within(screen.getByRole('group', { name: 'Your watchlist and watched status' })).getAllByRole('button');

		expect(buttons.map(button => button.textContent)).toEqual(['Add to watchlist', 'Mark watched', 'Upvote']);
	});

	it('leaves nothing in its optional places when not given them', () => {
		renderDetails();

		const buttons = screen.getAllByRole('button', { hidden: true }).map(button => button.textContent);
		expect(buttons).toEqual(['Add to watchlist', 'Mark watched', 'Links', 'Close']);
		expect(screen.getByRole('heading').parentElement?.children).toHaveLength(1);
	});
});
