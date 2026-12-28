import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import SortMenu from './SortMenu';

const options = [
	{ id: 'added', label: 'Recently added' },
	{ id: 'title', label: 'Title' },
] as const;

const renderMenu = () => {
	const onChange = vi.fn();
	render(<SortMenu label="Sort watchlist" options={[...options]} selected="added" onChange={onChange} />);
	const trigger = screen.getByRole('button', { name: 'Recently added' });
	return { onChange, trigger };
};

const menu = () => screen.queryByRole('menu', { name: 'Sort watchlist' });

afterEach(cleanup);

describe('SortMenu', () => {
	it('opens from its button', () => {
		const { trigger } = renderMenu();

		fireEvent.click(trigger);

		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(menu()?.hasAttribute('inert')).toBe(false);
	});

	it('chooses an option and closes, staying inert as it fades', async () => {
		const { onChange, trigger } = renderMenu();
		fireEvent.click(trigger);

		fireEvent.click(screen.getByRole('menuitemradio', { name: 'Title' }));

		expect(onChange).toHaveBeenCalledExactlyOnceWith('title');
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(menu()?.hasAttribute('inert')).toBe(true);
		await waitFor(() => expect(menu()).toBeNull());
	});

	it('closes on Escape from its button and on a press outside', async () => {
		const { trigger } = renderMenu();

		fireEvent.click(trigger);
		fireEvent.keyDown(trigger, { key: 'Escape' });
		await waitFor(() => expect(menu()).toBeNull());

		fireEvent.click(trigger);
		fireEvent.pointerDown(document.body);
		await waitFor(() => expect(menu()).toBeNull());
	});

	it('turns around when opened again as it fades', () => {
		const { trigger } = renderMenu();

		fireEvent.click(trigger);
		fireEvent.click(trigger);
		fireEvent.click(trigger);

		expect(menu()?.hasAttribute('inert')).toBe(false);
	});
});
