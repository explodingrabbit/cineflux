import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import UpvoteButton from './UpvoteButton';

afterEach(cleanup);

describe('UpvoteButton', () => {
	it.each([
		[0, false, 'Upvote', 'Upvote', 'false'],
		[1, true, 'Upvoted', 'Upvoted, 1 upvote', 'true'],
		[1, false, 'Upvote', 'Upvote, 1 upvote', 'false'],
		[3, true, 'Upvoted · 3', 'Upvoted, 3 upvotes', 'true'],
	])('with %i upvotes, mine %s, shows "%s" and says "%s"', (count, mine, visible, label, pressed) => {
		render(<UpvoteButton count={count} mine={mine} onToggle={() => {}} />);
		const button = screen.getByRole('button', { name: label });

		expect(button.textContent).toBe(visible);
		expect(button.getAttribute('aria-pressed')).toBe(pressed);
	});

	it('shows and describes itself with an error', () => {
		render(<UpvoteButton count={0} mine={false} onToggle={() => {}} error="Couldn’t save your upvote" />);
		const button = screen.getByRole('button', { name: 'Upvote' });

		expect(button.getAttribute('aria-describedby')).toBeTruthy();
		expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe('Couldn’t save your upvote');
	});
});
