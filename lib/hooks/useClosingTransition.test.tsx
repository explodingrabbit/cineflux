import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { useRef } from 'react';
import { useClosingTransition } from './useClosingTransition';

function Closing({ isClosing, onClosed }: { isClosing: boolean; onClosed: () => void }) {
	const ref = useRef<HTMLDivElement>(null);
	useClosingTransition(ref, isClosing, onClosed);
	return <div ref={ref} data-testid="closing" />;
}

// A closing transition the test ends by hand.
const stubTransition = () => {
	let finish!: () => void;
	const finished = new Promise<void>(resolve => {
		finish = resolve;
	});
	const original = HTMLElement.prototype.getAnimations;
	HTMLElement.prototype.getAnimations = () => [{ finished } as unknown as Animation];
	return {
		finish: () => act(async () => finish()),
		restore: () => {
			HTMLElement.prototype.getAnimations = original;
		},
	};
};

let restore = () => {};

afterEach(() => {
	cleanup();
	restore();
});

describe('useClosingTransition', () => {
	it('calls onClosed once the closing transition has finished', async () => {
		const transition = stubTransition();
		restore = transition.restore;
		const onClosed = vi.fn();
		const { rerender } = render(<Closing isClosing={false} onClosed={onClosed} />);

		rerender(<Closing isClosing onClosed={onClosed} />);
		await act(async () => {});
		expect(onClosed).not.toHaveBeenCalled();

		await transition.finish();
		expect(onClosed).toHaveBeenCalledOnce();
	});

	it('marks the element open, and inert only as it closes', () => {
		const { result, rerender } = renderHook(({ isClosing }) => useClosingTransition({ current: null }, isClosing), {
			initialProps: { isClosing: false },
		});
		expect(result.current).toEqual({ 'data-open': '', inert: false });

		rerender({ isClosing: true });
		expect(result.current).toEqual({ 'data-open': undefined, inert: true });
	});

	it('calls nothing while it isn\'t closing', async () => {
		const onClosed = vi.fn();
		render(<Closing isClosing={false} onClosed={onClosed} />);
		await act(async () => {});

		expect(onClosed).not.toHaveBeenCalled();
	});

	it('doesn\'t call onClosed once it has stopped closing, or unmounted', async () => {
		const transition = stubTransition();
		restore = transition.restore;
		const onClosed = vi.fn();
		const { rerender, unmount } = render(<Closing isClosing onClosed={onClosed} />);

		rerender(<Closing isClosing={false} onClosed={onClosed} />);
		rerender(<Closing isClosing onClosed={onClosed} />);
		unmount();
		await transition.finish();

		expect(onClosed).not.toHaveBeenCalled();
	});
});
