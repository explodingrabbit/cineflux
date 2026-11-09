import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import FilmMetaSummary from './FilmMetaSummary';

afterEach(() => {
	cleanup();
});

describe('FilmMetaSummary', () => {
	it('shows the rating with its vote count, the runtime and the genres', () => {
		render(<FilmMetaSummary rating={7.2} voteCount={1400} runtime={123} genres={['Crime', 'Drama']} />);

		expect(screen.getByText('7.2')).toBeTruthy();
		expect(screen.getByText('1.4K votes')).toBeTruthy();
		expect(screen.getByText('2h 3m')).toBeTruthy();
		expect(screen.getByText('Crime')).toBeTruthy();
		expect(screen.getByText('Drama')).toBeTruthy();
	});

	it('rounds the rating to one decimal place', () => {
		render(<FilmMetaSummary rating={7.249} voteCount={50} runtime={null} genres={[]} />);

		expect(screen.getByText('7.2')).toBeTruthy();
	});

	it('says "vote" for a single vote', () => {
		render(<FilmMetaSummary rating={8} voteCount={1} runtime={null} genres={[]} />);

		expect(screen.getByText('1 vote')).toBeTruthy();
	});

	it('leaves out the rating when there is none', () => {
		render(<FilmMetaSummary rating={null} voteCount={0} runtime={95} genres={['Drama']} />);

		expect(screen.queryByText(/votes?/)).toBeNull();
		expect(screen.getByText('1h 35m')).toBeTruthy();
		expect(screen.getByText('Drama')).toBeTruthy();
	});

	it('leaves out the runtime when there is none', () => {
		render(<FilmMetaSummary rating={7.2} voteCount={1400} runtime={null} genres={['Drama']} />);

		expect(screen.getByText('7.2')).toBeTruthy();
		expect(screen.queryByText('2h 3m')).toBeNull();
		expect(screen.getByText('Drama')).toBeTruthy();
	});
});
