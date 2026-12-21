import fs from 'fs';
import path from 'path';
import { ImageResponse } from 'next/og';
import { SITE_NAME } from '@/lib/site-metadata';

export const alt = SITE_NAME;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

// Link previews (Messenger, iMessage, Slack) won't show an SVG, so the
// wordmark is rasterised here.
export default function OpengraphImage() {
	const svg = fs.readFileSync(path.join(process.cwd(), 'app/cineflux.svg'), 'utf-8').replace(/currentColor/g, '#F4F4F5');
	const src = `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;

	return new ImageResponse(
		(
			<div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0B0B0C' }}>
				<img src={src} width={760} height={154} alt="" />
			</div>
		),
		size,
	);
}
