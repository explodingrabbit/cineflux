import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import WatchStatusControls from './WatchStatusControls';

afterEach(() => {
	cleanup();
});

const buttonNames = () => screen.queryAllByRole('button').map(button => button.getAttribute('aria-label'));

describe('WatchStatusControls', () => {
	it('offers only the bookmark for a film not on the watchlist (full)', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status={undefined} variant="full" title="Heat" onChange={onChange} />);

		expect(buttonNames()).toEqual(['Add Heat to watchlist']);
		fireEvent.click(screen.getByRole('button'));
		expect(onChange).toHaveBeenCalledWith('toWatch');
	});

	it('adds the eye once the film is listed, and the bookmark removes it', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status="toWatch" variant="full" title="Heat" onChange={onChange} />);

		expect(buttonNames()).toEqual(['Mark Heat as watched', 'Remove Heat from watchlist']);
		fireEvent.click(screen.getByRole('button', { name: 'Mark Heat as watched' }));
		expect(onChange).toHaveBeenLastCalledWith('watched');
		fireEvent.click(screen.getByRole('button', { name: 'Remove Heat from watchlist' }));
		expect(onChange).toHaveBeenLastCalledWith(undefined);
	});

	it('returns a watched film to unwatched through the eye, or removes it through the bookmark', () => {
		const onChange = vi.fn();
		render(<WatchStatusControls status="watched" variant="full" title="Heat" onChange={onChange} />);

		fireEvent.click(screen.getByRole('button', { name: 'Mark Heat as unwatched' }));
		expect(onChange).toHaveBeenLastCalledWith('toWatch');
		fireEvent.click(screen.getByRole('button', { name: 'Remove Heat from watchlist' }));
		expect(onChange).toHaveBeenLastCalledWith(undefined);
	});

	it('offers only the eye for the watched variant', () => {
		const { rerender } = render(<WatchStatusControls status="toWatch" variant="watched" title="Heat" onChange={vi.fn()} />);
		expect(buttonNames()).toEqual(['Mark Heat as watched']);

		rerender(<WatchStatusControls status="watched" variant="watched" title="Heat" onChange={vi.fn()} />);
		expect(buttonNames()).toEqual(['Mark Heat as unwatched']);
	});

	it('stops the click reaching the card around it', () => {
		const onCardClick = vi.fn();
		render(
			<div onClick={onCardClick}>
				<WatchStatusControls status={undefined} variant="full" title="Heat" onChange={vi.fn()} />
			</div>
		);

		fireEvent.click(screen.getByRole('button'));
		expect(onCardClick).not.toHaveBeenCalled();
	});
});
