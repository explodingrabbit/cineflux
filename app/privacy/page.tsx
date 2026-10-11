import fs from 'fs';
import path from 'path';
import type { Metadata } from 'next';
import Markdown from '@/components/Markdown';
import styles from '../legal.module.css';

export const metadata: Metadata = {
	title: 'Privacy Policy — Cineflux',
};

export default function PrivacyPage() {
	const content = fs.readFileSync(path.join(process.cwd(), 'app/privacy/content.md'), 'utf-8');

	return (
		<div className={styles.page}>
			<main className={styles.main}>
				<Markdown content={content} />
			</main>
		</div>
	);
}
