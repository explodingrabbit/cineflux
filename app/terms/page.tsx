import fs from 'fs';
import path from 'path';
import type { Metadata } from 'next';
import JsonLd from '@/components/JsonLd';
import Markdown from '@/components/Markdown';
import { pageMetadata, webPageJsonLd } from '@/lib/site-metadata';
import styles from '../legal.module.css';

const TITLE = 'Terms of Service — Cineflux';

export const metadata: Metadata = pageMetadata({
	title: TITLE,
	description: 'The terms for using Cineflux.',
	path: '/terms',
});

export default function TermsPage() {
	const content = fs.readFileSync(path.join(process.cwd(), 'app/terms/content.md'), 'utf-8');

	return (
		<div className={styles.page}>
			<JsonLd data={webPageJsonLd(TITLE, '/terms')} />
			<main className={styles.main}>
				<Markdown content={content} />
			</main>
		</div>
	);
}
