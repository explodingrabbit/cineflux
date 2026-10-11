import type { CSSProperties } from 'react';
import Image from 'next/image';
import styles from './CroppedImage.module.css';

type CroppedImageProps = {
	src: string;
	alt: string;
	// The image's intrinsic size, for next/image. It's always shown at the
	// frame's full width, at this aspect ratio.
	width: number;
	height: number;
	// How much of the image's top to show, in the same pixels as width and
	// height — the rest is cut off below a fade. The frame takes the crop's
	// aspect ratio, so the same part of the image shows at any frame width.
	// Defaults to the whole image.
	cropHeight?: number;
	// Passed straight through to next/image, so it picks a source matching
	// the frame's rendered width rather than the viewport's.
	sizes?: string;
	className?: string;
};

// A framed peek at the top of a taller image — e.g. a screenshot cropped to
// the part worth showing — fading out at the bottom edge rather than ending
// in a hard cut.
export default function CroppedImage({
	src,
	alt,
	width,
	height,
	cropHeight = height,
	sizes,
	className,
}: CroppedImageProps) {
	return (
		<div
			className={`${styles.frame} ${className ?? ''}`}
			style={{ '--crop-aspect': `${width} / ${cropHeight}` } as CSSProperties}
		>
			<div className={styles.viewport}>
				<Image src={src} alt={alt} width={width} height={height} sizes={sizes} className={styles.image} />
			</div>
		</div>
	);
}
