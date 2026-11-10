import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import FilmMetaSummary from './FilmMetaSummary';

afterEach(() => {
	cleanup();
});

const votes = (count: number) => `(${count.toLocaleString()})`;

describe('FilmMetaSummary', () => {
	it('shows the runtime, the rating with its vote count, and the genres', () => {
		render(<FilmMetaSummary rating={7.2} voteCount={1400} runtime={123} genres={['Crime', 'Drama']} />);

		expect(screen.getByText('2h 3m')).toBeTruthy();
		expect(screen.getByText('7.2')).toBeTruthy();
		expect(screen.getByText(votes(1400))).toBeTruthy();
		expect(screen.getByText('Crime')).toBeTruthy();
		expect(screen.getByText('Drama')).toBeTruthy();
	});

	it('puts the runtime ahead of the rating, and the votes after it', () => {
		render(<FilmMetaSummary rating={7.2} voteCount={1400} runtime={123} genres={[]} />);

		const follows = (a: HTMLElement, b: HTMLElement) =>
			Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

		expect(follows(screen.getByText('2h 3m'), screen.getByText('7.2'))).toBe(true);
		expect(follows(screen.getByText('7.2'), screen.getByText(votes(1400)))).toBe(true);
	});

	it('rounds the rating to one decimal place', () => {
		render(<FilmMetaSummary rating={7.249} voteCount={50} runtime={null} genres={[]} />);

		expect(screen.getByText('7.2')).toBeTruthy();
	});

	it('leaves out the rating and its votes when there is none', () => {
		render(<FilmMetaSummary rating={null} voteCount={0} runtime={95} genres={['Drama']} />);

		expect(screen.queryByText(votes(0))).toBeNull();
		expect(screen.getByText('1h 35m')).toBeTruthy();
		expect(screen.getByText('Drama')).toBeTruthy();
	});

	it('leaves out the runtime when there is none', () => {
		render(<FilmMetaSummary rating={7.2} voteCount={1400} runtime={null} genres={['Drama']} />);

		expect(screen.getByText('7.2')).toBeTruthy();
		expect(screen.queryByText('2h 3m')).toBeNull();
		expect(screen.getByText('Drama')).toBeTruthy();
	});

	it('renders nothing but the genres when they are all there is', () => {
		const { container } = render(<FilmMetaSummary rating={null} voteCount={0} runtime={null} genres={['Drama']} />);

		expect(container.querySelectorAll('div').length).toBe(2);
		expect(screen.getByText('Drama')).toBeTruthy();
	});

	it('renders nothing when there is nothing to show', () => {
		const { container } = render(<FilmMetaSummary rating={null} voteCount={0} runtime={null} genres={[]} />);

		expect(container.firstChild).toBeNull();
	});
});
