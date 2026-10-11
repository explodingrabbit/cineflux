import type { CSSProperties } from 'react';
import Image, { type StaticImageData } from 'next/image';
import styles from './CroppedImage.module.css';

type CroppedImageProps = {
	// A statically imported image, so next/image knows its intrinsic size.
	// It's always shown at the frame's full width, at that aspect ratio.
	src: StaticImageData;
	alt: string;
	// How much of the image's top to show, in the image's own pixels — the
	// rest is cut off below a fade. The frame takes the crop's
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
	cropHeight = src.height,
	sizes,
	className,
}: CroppedImageProps) {
	return (
		<div
			className={`${styles.frame} ${className ?? ''}`}
			style={{ '--crop-aspect': `${src.width} / ${cropHeight}` } as CSSProperties}
		>
			<div className={styles.viewport}>
				<Image src={src} alt={alt} sizes={sizes} className={styles.image} />
			</div>
		</div>
	);
}
