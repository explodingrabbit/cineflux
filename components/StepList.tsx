import type { ReactNode } from 'react';
import styles from './StepList.module.css';

export type Step = {
	// Decorative — shown in the step's tile, hidden from assistive tech, so
	// the title alone has to say what the step is.
	icon: ReactNode;
	title: string;
	body: string;
	// Anything shown under the body, e.g. an illustrative image.
	media?: ReactNode;
};

// A numbered sequence of steps, each with an icon tile joined to the next by
// a vertical line. Knows nothing about what the steps are for.
export default function StepList({ steps, className }: { steps: Step[]; className?: string }) {
	return (
		<ol className={`${styles.list} ${className ?? ''}`}>
			{steps.map((step, index) => (
				<li key={step.title} className={styles.step}>
					<div className={styles.rail} aria-hidden="true">
						<span className={styles.tile}>{step.icon}</span>
						{index < steps.length - 1 && <span className={styles.connector} />}
					</div>
					<div className={styles.content}>
						<span className={styles.number}>Step {index + 1}</span>
						<span className={styles.title}>{step.title}</span>
						<span className={styles.body}>{step.body}</span>
						{step.media && <div className={styles.media}>{step.media}</div>}
					</div>
				</li>
			))}
		</ol>
	);
}
