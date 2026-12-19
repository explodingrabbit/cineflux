import type { ReactNode } from 'react';
import Link from 'next/link';
import styles from './NoticeBar.module.css';

type NoticeBarProps = {
	icon: ReactNode;
	// One line, cut short with an ellipsis when it doesn't fit.
	message: ReactNode;
	// In place of message on a phone.
	shortMessage?: ReactNode;
	// The full message as plain text, shown on hover, for a message that may
	// be cut short.
	title?: string;
	// A link at the end of the bar. Left out while its label isn't known yet.
	action?: { href: string; label: string; shortLabel?: string };
};

// A full-width bar of context about the page, with an optional link.
export default function NoticeBar({ icon, message, shortMessage, title, action }: NoticeBarProps) {
	return (
		<div className={styles.bar}>
			<p className={styles.message} title={title}>
				{icon}
				<span className={styles.messageText}>
					<ResponsiveText text={message} shortText={shortMessage} />
				</span>
			</p>
			{action && (
				<Link href={action.href} className={styles.action}>
					<ResponsiveText text={action.label} shortText={action.shortLabel} />
				</Link>
			)}
		</div>
	);
}

function ResponsiveText({ text, shortText }: { text: ReactNode; shortText?: ReactNode }) {
	if (!shortText) return text;
	return (
		<>
			<span className={styles.long}>{text}</span>
			<span className={styles.short}>{shortText}</span>
		</>
	);
}
