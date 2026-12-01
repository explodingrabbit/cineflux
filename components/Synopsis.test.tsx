import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Synopsis from './Synopsis';

const TEXT = 'Years after vanishing, Travis wanders out of the Texas desert.';

// jsdom does no layout, so a clamp has to be faked through the two heights
// the component compares.
const fakeClamp = (clamped: boolean) => {
	vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(clamped ? 120 : 40);
	vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40);
};

afterEach(() => {
	cleanup();
	vi.restoreAllMocks();
});

describe('Synopsis', () => {
	it('offers no toggle when the text fits', () => {
		fakeClamp(false);
		render(<Synopsis lead="A place for dreams." text={TEXT} />);

		expect(screen.getByText(TEXT)).toBeTruthy();
		expect(screen.queryByRole('button')).toBeNull();
	});

	it('expands clamped text and collapses it again', () => {
		fakeClamp(true);
		render(<Synopsis text={TEXT} />);

		const more = screen.getByRole('button', { name: /More/ });
		expect(more.getAttribute('aria-expanded')).toBe('false');
		expect(more.getAttribute('aria-controls')).toBe(screen.getByText(TEXT).id);

		fireEvent.click(more);
		const less = screen.getByRole('button', { name: 'Less' });
		expect(less.getAttribute('aria-expanded')).toBe('true');

		fireEvent.click(less);
		expect(screen.getByRole('button', { name: /More/ })).toBeTruthy();
	});

	it('toggles from a click anywhere on the text', () => {
		fakeClamp(true);
		render(<Synopsis lead="A place for dreams." text={TEXT} />);

		fireEvent.click(screen.getByText(TEXT));
		expect(screen.getByRole('button', { name: 'Less' })).toBeTruthy();

		fireEvent.click(screen.getByText('A place for dreams.'));
		expect(screen.getByRole('button', { name: /More/ })).toBeTruthy();
	});

	it('shows just the lead when there is no text', () => {
		fakeClamp(true);
		render(<Synopsis lead="A place for dreams." text={null} />);

		expect(screen.getByText('A place for dreams.')).toBeTruthy();
		expect(screen.queryByRole('button')).toBeNull();
	});
});
