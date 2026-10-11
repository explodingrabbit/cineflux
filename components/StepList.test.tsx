import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import StepList from './StepList';

afterEach(() => {
	cleanup();
});

const STEPS = [
	{ icon: <svg data-testid="icon-1" />, title: 'Find a film', body: 'Search for one.', media: <p>Search screenshot</p> },
	{ icon: <svg data-testid="icon-2" />, title: 'Follow the thread', body: 'See what connects.' },
	{ icon: <svg data-testid="icon-3" />, title: 'Pick by mood', body: 'Filter your list.', media: <p>Mood screenshot</p> },
];

describe('StepList', () => {
	it('renders each step in order, numbered, with its title and body', () => {
		render(<StepList steps={STEPS} />);
		const items = within(screen.getByRole('list')).getAllByRole('listitem');

		expect(items).toHaveLength(3);
		items.forEach((item, i) => {
			expect(within(item).getByText(`Step ${i + 1}`)).toBeTruthy();
			expect(within(item).getByText(STEPS[i].title)).toBeTruthy();
			expect(within(item).getByText(STEPS[i].body)).toBeTruthy();
		});
	});

	it('shows media only for the steps that have it', () => {
		render(<StepList steps={STEPS} />);
		const [first, second, third] = within(screen.getByRole('list')).getAllByRole('listitem');

		expect(within(first).getByText('Search screenshot')).toBeTruthy();
		expect(within(second).queryByText(/screenshot/)).toBeNull();
		expect(within(third).getByText('Mood screenshot')).toBeTruthy();
	});

	it('hides the icons from assistive tech', () => {
		render(<StepList steps={STEPS} />);
		expect(screen.getByTestId('icon-1').closest('[aria-hidden="true"]')).not.toBeNull();
	});
});
