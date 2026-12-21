import fs from 'fs';
import path from 'path';
import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import Markdown from '@/components/Markdown';
import { pageMetadata, webPageJsonLd } from '@/lib/site-metadata';
import styles from '../legal.module.css';

const TITLE = 'Privacy Policy — Cineflux';

export const metadata: Metadata = pageMetadata({
	title: TITLE,
	description: "What data Cineflux collects and how it's used.",
	path: '/privacy',
});

export default function PrivacyPage() {
	const content = fs.readFileSync(path.join(process.cwd(), 'app/privacy/content.md'), 'utf-8');

	return (
		<div className={styles.page}>
			<JsonLd data={webPageJsonLd(TITLE, '/privacy')} />
			<main className={styles.main}>
				<Markdown content={content} />
			</main>
		</div>
	);
}
