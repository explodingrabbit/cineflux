import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import UpvoteToggle from './UpvoteToggle';

afterEach(() => {
	cleanup();
});

const toggle = () => screen.getByRole('button');
const corner = (element: Element) => element.closest('[class*="corner"]');

describe('UpvoteToggle', () => {
	it.each([
		// count, mine, label, tooltip, pressed, tone, count label, always visible
		[0, false, 'Upvote Stalker', 'Upvote', 'false', 'idle', null, false],
		[1, true, 'Upvote Stalker, 1 upvote', 'Remove upvote (1 upvote)', 'true', 'mine', null, true],
		[3, true, 'Upvote Stalker, 3 upvotes', 'Remove upvote (3 upvotes)', 'true', 'mine', '3', true],
		[1, false, 'Upvote Stalker, 1 upvote', 'Upvote (1 upvote)', 'false', 'others', null, true],
		[2, false, 'Upvote Stalker, 2 upvotes', 'Upvote (2 upvotes)', 'false', 'others', '2', true],
	])('with %i upvotes, mine %s: %s', (count, mine, label, tooltip, pressed, tone, countLabel, isPinned) => {
		render(<UpvoteToggle title="Stalker" count={count} mine={mine} onToggle={() => {}} />);

		const button = screen.getByRole('button', { name: label });
		expect(button.getAttribute('aria-pressed')).toBe(pressed);
		expect(button.title).toBe(tooltip);
		expect(button.className).toContain(tone);
		expect(button.textContent).toBe(countLabel ?? '');
		expect(corner(button)?.className.includes('pinned')).toBe(isPinned);
	});

	it('fills the arrow once there\'s any upvote', () => {
		const { rerender } = render(<UpvoteToggle title="Stalker" count={0} mine={false} onToggle={() => {}} />);
		const outline = toggle().innerHTML;

		rerender(<UpvoteToggle title="Stalker" count={1} mine={false} onToggle={() => {}} />);

		expect(toggle().innerHTML).not.toBe(outline);
	});

	it('toggles without letting the click reach the card\'s link', () => {
		const onToggle = vi.fn();
		const onCardClick = vi.fn();
		render(
			<div onClick={onCardClick}>
				<UpvoteToggle title="Stalker" count={0} mine={false} onToggle={onToggle} />
			</div>
		);

		const event = new MouseEvent('click', { bubbles: true, cancelable: true });
		fireEvent(toggle(), event);

		expect(onToggle).toHaveBeenCalledTimes(1);
		expect(onCardClick).not.toHaveBeenCalled();
		expect(event.defaultPrevented).toBe(true);
	});

	it('is a static indicator, not a button, without onToggle', () => {
		render(<UpvoteToggle title="Stalker" count={3} mine={false} />);

		expect(screen.queryByRole('button')).toBeNull();
		const indicator = screen.getByRole('img', { name: 'Stalker, 3 upvotes' });
		expect(indicator.textContent).toBe('3');
		expect(corner(indicator)?.className).toContain('pinned');
	});

	it('shows nothing without onToggle or upvotes', () => {
		const { container } = render(<UpvoteToggle title="Stalker" count={0} mine={false} />);

		expect(container.innerHTML).toBe('');
	});

	it('describes the button with an error, in place of its title, while there is one', () => {
		const { rerender } = render(<UpvoteToggle title="Stalker" count={0} mine={false} onToggle={() => {}} />);
		expect(toggle().getAttribute('aria-describedby')).toBeNull();
		expect(toggle().title).toBe('Upvote');

		rerender(<UpvoteToggle title="Stalker" count={0} mine={false} onToggle={() => {}} error="Couldn’t save your upvote" />);

		const describedBy = toggle().getAttribute('aria-describedby');
		expect(document.getElementById(describedBy ?? '')?.textContent).toBe('Couldn’t save your upvote');
		expect(toggle().hasAttribute('title')).toBe(false);
	});
});
