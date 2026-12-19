import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import GenreFilterPanel from './GenreFilterPanel';

afterEach(() => {
	cleanup();
});

const GENRES = [
	'Action', 'Adventure', 'Animation', 'Comedy', 'Crime', 'Documentary', 'Drama', 'Family', 'Fantasy', 'History',
	'Horror', 'Music', 'Mystery', 'Romance', 'Science Fiction', 'TV Movie', 'Thriller', 'War', 'Western',
];

describe('GenreFilterPanel', () => {
	it('shows a chip for every genre, with nothing held back behind a reveal', () => {
		render(
			<GenreFilterPanel genreCounts={GENRES.map(name => ({ name, count: 1 }))} selected={[]} onChange={() => {}} />
		);

		expect(screen.getAllByRole('button').map(chip => chip.getAttribute('aria-label'))).toEqual(
			GENRES.map(name => `${name}, 1`)
		);
	});
});
