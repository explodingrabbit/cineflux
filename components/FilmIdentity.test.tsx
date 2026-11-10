import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import FilmIdentity from './FilmIdentity';

afterEach(() => {
	cleanup();
});

describe('FilmIdentity', () => {
	it('shows the title with its year, the credit and the tagline', () => {
		render(<FilmIdentity title="Thief" year={1981} credit="Directed by Michael Mann" tagline="One last score" />);

		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Thief1981');
		expect(screen.getByText('Directed by Michael Mann')).toBeTruthy();
		expect(screen.getByText('One last score')).toBeTruthy();
	});

	it('leaves out whatever is absent', () => {
		const { container } = render(<FilmIdentity title="Thief" year="" credit={null} tagline={undefined} />);

		expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Thief');
		expect(container.querySelectorAll('p')).toHaveLength(0);
	});

	it('keeps just the credit and tagline when there is no title', () => {
		render(<FilmIdentity year={1981} credit="Directed by Michael Mann" tagline="One last score" />);

		expect(screen.queryByRole('heading')).toBeNull();
		expect(screen.queryByText('1981')).toBeNull();
		expect(screen.getByText('Directed by Michael Mann')).toBeTruthy();
		expect(screen.getByText('One last score')).toBeTruthy();
	});

	it('renders nothing when it has nothing to show', () => {
		const { container } = render(<FilmIdentity year={1981} />);

		expect(container.firstChild).toBeNull();
	});

	it('uses the heading level it is given', () => {
		render(<FilmIdentity title="Thief" headingAs="h4" />);

		expect(screen.getByRole('heading', { level: 4 }).textContent).toBe('Thief');
	});
});
