import { describe, expect, it, vi } from 'vitest';
import type { MouseEvent } from 'react';
import { previewOnPlainClick } from './useFilmPreview';

const click = (init: Partial<{ button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean }> = {}) => {
	const event = {
		button: 0,
		metaKey: false,
		ctrlKey: false,
		shiftKey: false,
		altKey: false,
		defaultPrevented: false,
		...init,
		preventDefault: vi.fn(),
	};
	return event as unknown as MouseEvent<HTMLAnchorElement> & { preventDefault: ReturnType<typeof vi.fn> };
};

describe('previewOnPlainClick', () => {
	it('opens the preview in place of the link on a plain click', () => {
		const open = vi.fn(() => true);
		const event = click();

		previewOnPlainClick(open)(event);

		expect(open).toHaveBeenCalledOnce();
		expect(event.preventDefault).toHaveBeenCalledOnce();
	});

	it('follows the link where the preview doesn\'t open', () => {
		const event = click();

		previewOnPlainClick(() => false)(event);

		expect(event.preventDefault).not.toHaveBeenCalled();
	});

	it.each([
		['Cmd', { metaKey: true }],
		['Ctrl', { ctrlKey: true }],
		['Shift', { shiftKey: true }],
		['Alt', { altKey: true }],
		['middle button', { button: 1 }],
	])('leaves a %s click to the link', (_, init) => {
		const open = vi.fn(() => true);
		const event = click(init);

		previewOnPlainClick(open)(event);

		expect(open).not.toHaveBeenCalled();
		expect(event.preventDefault).not.toHaveBeenCalled();
	});
});
