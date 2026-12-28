'use client';

import type { ComponentProps } from 'react';
import { useControlledDialog } from '@/lib/hooks/useControlledDialog';
import { useHistoryLayer } from '@/lib/hooks/useHistoryLayer';
import { useScrollLock } from '@/lib/hooks/useScrollLock';
import DialogPanel from './DialogPanel';
import FilmPreview from './FilmPreview';
import styles from './FilmPreviewSheet.module.css';

type FilmPreviewSheetProps = Omit<ComponentProps<typeof FilmPreview>, 'onClose' | 'moreLikeThis'> & {
	// The page's scroll position when it opened.
	scrollY: number;
	onClose: () => void;
};

// The film preview as a modal over the dimmed page: a bottom sheet on a
// phone and a centred card above that. Open while it's mounted, with a
// history entry of its own so Back closes it.
export default function FilmPreviewSheet({ scrollY, onClose, ...previewProps }: FilmPreviewSheetProps) {
	const { dialogRef, handleBackdropClick } = useControlledDialog(true, onClose, { unmountsOnClose: true });
	const close = () => dialogRef.current?.close();
	const layer = useHistoryLayer(true, close, true);
	useScrollLock(true, scrollY);

	// "More like this" replaces the preview's entry with the film's page, so
	// Back from there returns to the page underneath, not to the preview.
	const moreLikeThis = {
		replace: layer.replace,
		onClick: () => {
			layer.release();
			onClose();
		},
	};

	return (
		<DialogPanel
			dialogRef={dialogRef}
			onBackdropClick={handleBackdropClick}
			title={previewProps.film.title}
			size="compact"
			hideHeader
			contentScrolls
			className={styles.sheet}
		>
			<FilmPreview {...previewProps} onClose={close} moreLikeThis={moreLikeThis} />
		</DialogPanel>
	);
}
