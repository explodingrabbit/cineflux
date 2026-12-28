'use client';

import type { ComponentProps } from 'react';
import type { OpenFilmPreview } from '@/lib/hooks/useFilmPreview';
import FilmPreviewPanel from './FilmPreviewPanel';
import FilmPreviewSheet from './FilmPreviewSheet';

type FilmPreviewLayerProps = Omit<ComponentProps<typeof FilmPreviewSheet>, 'scrollY' | 'onClose'> & {
	preview: OpenFilmPreview;
	// returnFocus: as for the panel.
	onClose: (returnFocus?: boolean) => void;
	// As for the panel. The sheet plays its own closing transition before
	// calling onClose.
	isClosing?: boolean;
	onClosed?: () => void;
};

// An open preview, as the panel beside its card or as the sheet.
export default function FilmPreviewLayer({ preview, onClose, isClosing, onClosed, ...previewProps }: FilmPreviewLayerProps) {
	if (preview.mode === 'panel') {
		return (
			<FilmPreviewPanel
				key={preview.anchorName}
				anchorName={preview.anchorName}
				link={preview.link}
				onClose={onClose}
				isClosing={isClosing}
				onClosed={onClosed}
				{...previewProps}
			/>
		);
	}
	return <FilmPreviewSheet scrollY={preview.scrollY} onClose={() => onClose()} {...previewProps} />;
}
