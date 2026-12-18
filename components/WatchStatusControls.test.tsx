import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WatchStatusControls from './WatchStatusControls';

afterEach(() => {
	cleanup();
});

const buttonNames = () => screen.queryAllByRole('button').map(button => button.getAttribute('aria-label'));

describe('WatchStatusControls', () => {
	it('offers the eye and the bookmark for a film not on the watchlist (full)', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status={undefined} variant="full" title="Heat" onChange={onChange} />);

		expect(buttonNames()).toEqual(['Mark Heat as watched', 'Add Heat to watchlist']);
		fireEvent.click(screen.getByRole('button', { name: 'Add Heat to watchlist' }));
		expect(onChange).toHaveBeenLastCalledWith('toWatch');
		fireEvent.click(screen.getByRole('button', { name: 'Mark Heat as watched' }));
		expect(onChange).toHaveBeenLastCalledWith('watchedOnly');
	});

	it('marks a listed film watched through the eye, and the bookmark removes it', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status="toWatch" variant="full" title="Heat" onChange={onChange} />);

		expect(buttonNames()).toEqual(['Mark Heat as watched', 'Remove Heat from watchlist']);
		fireEvent.click(screen.getByRole('button', { name: 'Mark Heat as watched' }));
		expect(onChange).toHaveBeenLastCalledWith('watched');
		fireEvent.click(screen.getByRole('button', { name: 'Remove Heat from watchlist' }));
		expect(onChange).toHaveBeenLastCalledWith(undefined);
	});

	it('returns a watched film to the queue through the eye, and queues it through the bookmark too', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status="watched" variant="full" title="Heat" onChange={onChange} />);

		fireEvent.click(screen.getByRole('button', { name: 'Mark Heat as unwatched' }));
		expect(onChange).toHaveBeenLastCalledWith('toWatch');
		fireEvent.click(screen.getByRole('button', { name: 'Add Heat to watchlist' }));
		expect(onChange).toHaveBeenLastCalledWith('toWatch');
	});

	it('takes a film saved straight as watched off the list through the eye, and queues it through the bookmark', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status="watchedOnly" variant="full" title="Heat" onChange={onChange} />);

		fireEvent.click(screen.getByRole('button', { name: 'Mark Heat as unwatched' }));
		expect(onChange).toHaveBeenLastCalledWith(undefined);
		fireEvent.click(screen.getByRole('button', { name: 'Add Heat to watchlist' }));
		expect(onChange).toHaveBeenLastCalledWith('toWatch');
	});

	it('offers only the eye for the watched variant', () => {
		const { rerender } = render(<WatchStatusControls status="toWatch" variant="watched" title="Heat" onChange={vi.fn()} />);
		expect(buttonNames()).toEqual(['Mark Heat as watched']);

		rerender(<WatchStatusControls status="watched" variant="watched" title="Heat" onChange={vi.fn()} />);
		expect(buttonNames()).toEqual(['Mark Heat as unwatched']);
	});

	it('offers only the bookmark for the bookmark variant, as a toggle naming the film', () => {
		const onChange = vi.fn();
		const { rerender } = render(<WatchStatusControls status={undefined} variant="bookmark" title="Heat" onChange={onChange} />);

		const bookmark = screen.getByRole('button', { name: 'Add Heat to watchlist' });
		expect(buttonNames()).toEqual(['Add Heat to watchlist']);
		expect(bookmark.getAttribute('aria-pressed')).toBe('false');
		fireEvent.click(bookmark);
		expect(onChange).toHaveBeenLastCalledWith('toWatch');

		rerender(<WatchStatusControls status="toWatch" variant="bookmark" title="Heat" onChange={onChange} />);
		expect(bookmark.getAttribute('aria-pressed')).toBe('true');
		fireEvent.click(bookmark);
		expect(onChange).toHaveBeenLastCalledWith(undefined);
	});

	it('shows the film\'s status as a badge for the bookmark variant, whatever it is', () => {
		const onChange = vi.fn();
		const badge = () => container.querySelector('span[aria-hidden="true"]');
		const { container, rerender } = render(<WatchStatusControls status={undefined} variant="bookmark" title="Heat" onChange={onChange} />);
		expect(badge()).toBeNull();

		rerender(<WatchStatusControls status="toWatch" variant="bookmark" title="Heat" onChange={onChange} />);
		expect(badge()).not.toBeNull();

		rerender(<WatchStatusControls status="watched" variant="bookmark" title="Heat" onChange={onChange} />);
		expect(badge()).not.toBeNull();
		expect(screen.getByRole('button', { name: 'Add Heat to watchlist' }).getAttribute('aria-pressed')).toBe('false');
		fireEvent.click(screen.getByRole('button'));
		expect(onChange).toHaveBeenLastCalledWith('toWatch');
	});

	it('stops the click reaching the card around it', () => {
		const onCardClick = vi.fn();
		render(
			<div onClick={onCardClick}>
				<WatchStatusControls status={undefined} variant="full" title="Heat" onChange={vi.fn()} />
			</div>
		);

		screen.getAllByRole('button').forEach(button => fireEvent.click(button));
		expect(onCardClick).not.toHaveBeenCalled();
	});
});
