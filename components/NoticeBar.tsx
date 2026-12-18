import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './NoticeBar.module.css';

type NoticeBarProps = {
	icon: ReactNode;
	message: string;
	// In place of message on a phone.
	shortMessage?: string;
	// A link at the end of the bar. Left out while its label isn't known yet.
	action?: { href: string; label: string; shortLabel?: string };
};

// A full-width bar of context about the page, with an optional link.
export default function NoticeBar({ icon, message, shortMessage, action }: NoticeBarProps) {
	return (
		<div className={styles.bar}>
			<p className={styles.message}>
				{icon}
				<ResponsiveText text={message} shortText={shortMessage} />
			</p>
			{action && (
				<Link href={action.href} className={styles.action}>
					<ResponsiveText text={action.label} shortText={action.shortLabel} />
				</Link>
			)}
		</div>
	);
}

function ResponsiveText({ text, shortText }: { text: string; shortText?: string }) {
	if (!shortText) return text;
	return (
		<>
			<span className={styles.long}>{text}</span>
			<span className={styles.short}>{shortText}</span>
		</>
	);
}
