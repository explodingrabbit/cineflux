import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import FilmPreviewPanel from './FilmPreviewPanel';

vi.mock('./FilmPreview', () => ({
	default: ({ onClose }: { onClose: () => void }) => (
		<div data-testid="preview-scroll">
			<button type="button" onClick={onClose}>Close</button>
			<dialog open><button type="button">Not now</button></dialog>
		</div>
	),
}));

const setScrollY = (value: number) => Object.defineProperty(window, 'scrollY', { value, configurable: true });

beforeAll(() => {
	// jsdom has no popover API, so the panel never opens and stays hidden from
	// role queries.
	HTMLElement.prototype.showPopover = vi.fn();
	HTMLElement.prototype.hidePopover = vi.fn();
});

let row: HTMLDivElement;
let link: HTMLAnchorElement;
let outside: HTMLButtonElement;

beforeEach(() => {
	setScrollY(500);
	row = document.createElement('div');
	row.style.overflowX = 'auto';
	const card = document.createElement('div');
	link = document.createElement('a');
	link.href = '/film/7-solaris';
	card.append(link);
	row.append(card);
	outside = document.createElement('button');
	document.body.append(row, outside);
});

afterEach(() => {
	cleanup();
	document.body.innerHTML = '';
});

const renderPanel = () => {
	const onClose = vi.fn();
	render(
		<FilmPreviewPanel
			anchorName="--a"
			link={link}
			onClose={onClose}
			film={{ id: 7, title: 'Solaris', year: 1972, posterPath: null }}
			status={undefined}
			onStatusChange={() => {}}
		/>
	);
	return onClose;
};

const scrollPage = (to: number) => {
	setScrollY(to);
	fireEvent.scroll(document);
};

describe('FilmPreviewPanel', () => {
	it('opens as a non-modal dialog named after the film, with focus inside', () => {
		renderPanel();
		const panel = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Solaris"]');

		expect(panel?.showPopover).toHaveBeenCalled();
		expect(panel?.getAttribute('aria-modal')).toBeNull();
		expect(document.activeElement).toBe(panel);
	});

	it('closes once the page has scrolled past 40px, and not before', () => {
		const onClose = renderPanel();

		scrollPage(540);
		expect(onClose).not.toHaveBeenCalled();

		scrollPage(460 - 1);
		expect(onClose).toHaveBeenCalledExactlyOnceWith(true);
	});

	it('closes once the card\'s row has scrolled past 40px', () => {
		const onClose = renderPanel();

		row.scrollLeft = 41;
		fireEvent.scroll(row);

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('ignores scrolling inside it', () => {
		const onClose = renderPanel();
		const inside = screen.getByTestId('preview-scroll');

		inside.scrollTop = 200;
		fireEvent.scroll(inside);

		expect(onClose).not.toHaveBeenCalled();
	});

	it('closes on a press outside, keeping focus where it is when it wasn\'t inside', () => {
		const onClose = renderPanel();
		outside.focus();

		fireEvent.pointerDown(outside);

		expect(onClose).toHaveBeenCalledExactlyOnceWith(false);
	});

	it('leaves a press on its card to the card', () => {
		const onClose = renderPanel();

		fireEvent.pointerDown(link);

		expect(onClose).not.toHaveBeenCalled();
	});

	it('closes on Escape and Close, returning focus', () => {
		const onClose = renderPanel();

		fireEvent.keyDown(document, { key: 'Escape' });
		fireEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }));

		expect(onClose.mock.calls).toEqual([[true], [true]]);
	});

	it('stays open under a dialog opened from it', () => {
		const onClose = renderPanel();
		const notNow = screen.getByRole('button', { name: 'Not now', hidden: true });

		fireEvent.pointerDown(notNow);
		fireEvent.keyDown(notNow, { key: 'Escape' });

		expect(onClose).not.toHaveBeenCalled();
	});
});

describe('FilmPreviewPanel closing', () => {
	const panelProps = {
		anchorName: '--a',
		film: { id: 7, title: 'Solaris', year: 1972, posterPath: null },
		status: undefined,
		onStatusChange: () => {},
	};

	const renderClosing = () => {
		const onClose = vi.fn();
		const onClosed = vi.fn();
		const view = render(<FilmPreviewPanel {...panelProps} link={link} onClose={onClose} onClosed={onClosed} />);
		const panel = document.querySelector<HTMLElement>('[role="dialog"]')!;
		let finish!: () => void;
		const finished = new Promise<void>(resolve => {
			finish = resolve;
		});
		panel.getAnimations = () => [{ finished } as unknown as Animation];
		const setClosing = (isClosing: boolean) =>
			view.rerender(<FilmPreviewPanel {...panelProps} link={link} onClose={onClose} onClosed={onClosed} isClosing={isClosing} />);
		return { panel, onClose, onClosed, finish, setClosing };
	};

	it('hides, and reports it has closed once its closing transition has finished', async () => {
		const { panel, onClosed, finish, setClosing } = renderClosing();
		vi.mocked(panel.hidePopover).mockClear();

		setClosing(true);
		expect(panel.hidePopover).toHaveBeenCalledOnce();
		await act(async () => {});
		expect(onClosed).not.toHaveBeenCalled();

		await act(async () => finish());
		expect(onClosed).toHaveBeenCalledOnce();
	});

	it('ignores the page while it closes', () => {
		const { onClose, setClosing } = renderClosing();

		setClosing(true);
		scrollPage(600);
		fireEvent.pointerDown(outside);
		fireEvent.keyDown(document, { key: 'Escape' });

		expect(onClose).not.toHaveBeenCalled();
	});

	it('opens again, without reporting it has closed, when reopened as it closes', async () => {
		const { panel, onClosed, finish, setClosing } = renderClosing();

		setClosing(true);
		vi.mocked(panel.showPopover).mockClear();
		setClosing(false);
		await act(async () => finish());

		expect(panel.showPopover).toHaveBeenCalledOnce();
		expect(onClosed).not.toHaveBeenCalled();
	});
});
