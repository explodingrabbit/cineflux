import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useEffect } from 'react';
import DialogPanel, { type DialogMobileChrome } from './DialogPanel';

afterEach(cleanup);

function OpenPanel({ mobileChrome, onClose }: { mobileChrome?: DialogMobileChrome; onClose: () => void }) {
	const dialogRef = useRef<HTMLDialogElement>(null);
	useEffect(() => {
		const dialog = dialogRef.current!;
		dialog.showModal();
		dialog.addEventListener('close', onClose);
	}, [onClose]);
	return (
		<DialogPanel dialogRef={dialogRef} onBackdropClick={() => {}} title="Search" mobileChrome={mobileChrome}>
			<p>Body</p>
		</DialogPanel>
	);
}

describe('DialogPanel mobile chrome', () => {
	it('renders no Back row or bar without it', () => {
		render(<OpenPanel onClose={() => {}} />);

		expect(screen.queryByRole('button', { name: /Back/ })).toBeNull();
	});

	it('names where Back goes, and closes the dialog from it', () => {
		const onClose = vi.fn();
		render(
			<OpenPanel
				onClose={onClose}
				mobileChrome={{ back: { label: 'Fight Club', posterPath: null }, actionBar: <nav aria-label="Main" /> }}
			/>
		);

		const back = screen.getByRole('button', { name: 'Back to Fight Club' });
		expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy();

		fireEvent.click(back);
		expect(onClose).toHaveBeenCalledOnce();
	});

	it('falls back to a plain Back with no label', () => {
		render(<OpenPanel onClose={() => {}} mobileChrome={{ back: {}, actionBar: null }} />);

		expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();
	});
});
