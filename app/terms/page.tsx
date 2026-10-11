import fs from 'fs';
import path from 'path';
import type { Metadata } from 'next';
import Markdown from '@/components/Markdown';
import styles from '../legal.module.css';

export const metadata: Metadata = {
	title: 'Terms of Service — Cineflux',
};

export default function TermsPage() {
	const content = fs.readFileSync(path.join(process.cwd(), 'app/terms/content.md'), 'utf-8');

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				<Markdown content={content} />
			</main>
		</div>
	);
}
