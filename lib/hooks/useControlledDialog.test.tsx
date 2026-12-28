import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { useControlledDialog } from './useControlledDialog';

const settle = () => new Promise(resolve => setTimeout(resolve, 0));

function Dialog({ onClose, unmountsOnClose }: { onClose: () => void; unmountsOnClose?: boolean }) {
	const { dialogRef } = useControlledDialog(true, onClose, { unmountsOnClose });
	return <dialog ref={dialogRef} />;
}

// A closing transition the test ends by hand.
const stubClosingTransition = (dialog: HTMLDialogElement) => {
	let finish!: () => void;
	const finished = new Promise<void>(resolve => {
		finish = resolve;
	});
	dialog.getAnimations = () => [{ finished } as unknown as Animation];
	return finish;
};

afterEach(cleanup);

describe('useControlledDialog', () => {
	it('reports a close at once', async () => {
		const onClose = vi.fn();
		const { container } = render(<Dialog onClose={onClose} />);
		const dialog = container.querySelector('dialog')!;
		stubClosingTransition(dialog);

		dialog.close();
		await settle();

		expect(onClose).toHaveBeenCalledOnce();
	});

	it('reports a close only once its closing transition has finished, for a dialog that unmounts on close', async () => {
		const onClose = vi.fn();
		const { container } = render(<Dialog onClose={onClose} unmountsOnClose />);
		const dialog = container.querySelector('dialog')!;
		const finish = stubClosingTransition(dialog);

		dialog.close();
		await settle();
		expect(onClose).not.toHaveBeenCalled();

		finish();
		await settle();
		expect(onClose).toHaveBeenCalledOnce();
	});

	it('doesn\'t report a close for a dialog its caller has already dropped', async () => {
		const onClose = vi.fn();
		const { container, unmount } = render(<Dialog onClose={onClose} unmountsOnClose />);
		const dialog = container.querySelector('dialog')!;
		const finish = stubClosingTransition(dialog);

		dialog.close();
		await settle();
		unmount();
		finish();
		await settle();

		expect(onClose).not.toHaveBeenCalled();
	});
});
