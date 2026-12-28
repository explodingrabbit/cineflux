'use client';

import { useId, useLayoutEffect, useRef, useState } from 'react';
import styles from './Synopsis.module.css';

type SynopsisProps = {
	// A short line above the text. Inside a container named compact, it only
	// shows once expanded.
	lead?: string | null;
	text?: string | null;
};

// Text clamped to a few lines, with a More/Less toggle that only appears when
// the clamp actually cuts something off. A caller showing a different item's
// text should remount it (via `key`) so it starts collapsed again.
export default function Synopsis({ lead, text }: SynopsisProps) {
	const [expanded, setExpanded] = useState(false);
	const [clamped, setClamped] = useState(false);
	const textRef = useRef<HTMLParagraphElement>(null);
	const textId = useId();

	// Measured only while collapsed: expanded, the text is never cut off. The
	// clamp's line count changes inside a container named compact, so a
	// resize can clamp or unclamp it.
	useLayoutEffect(() => {
		const el = textRef.current;
		if (!el || expanded) return;
		const measure = () => setClamped(el.scrollHeight > el.clientHeight + 1);
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(el);
		return () => observer.disconnect();
	}, [expanded, text]);

	// The whole block toggles, with the button as its keyboard and screen
	// reader control: the button's own click bubbles up to the block's handler.
	// A click that ends a text selection is left alone.
	const toggleable = expanded || clamped;
	const handleClick = () => {
		if (!toggleable) return;
		if (window.getSelection()?.toString()) return;
		setExpanded(!expanded);
	};

	let toggle = null;
	if (expanded) {
		toggle = (
			<button type="button" className={styles.toggle} aria-expanded="true" aria-controls={textId}>
				Less
			</button>
		);
	} else if (clamped) {
		toggle = (
			<button type="button" className={`${styles.toggle} ${styles.more}`} aria-expanded="false" aria-controls={textId}>
				<span className={styles.ellipsis} aria-hidden="true">…</span>
				More
			</button>
		);
	}

	let textClass = styles.text;
	if (!expanded && lead) {
		textClass = `${styles.text} ${styles.clampedWithLead}`;
	} else if (!expanded) {
		textClass = `${styles.text} ${styles.clamped}`;
	}

	return (
		<div className={`${styles.synopsis} ${expanded ? styles.expanded : ''} ${toggleable ? styles.toggleable : ''}`} onClick={handleClick}>
			{lead && <p className={styles.lead}>{lead}</p>}
			{text && (
				<div className={styles.body}>
					<p id={textId} ref={textRef} className={textClass}>{text}</p>
					{toggle}
				</div>
			)}
		</div>
	);
}
