import { useId, type InputHTMLAttributes, type ReactNode, type Ref } from 'react';
import styles from './TextField.module.css';

type TextFieldProps = {
	label: string;
	// Shown under the field, and read out with it.
	hint?: string;
	// e.g. a button, on the same line as the field.
	trailing?: ReactNode;
	inputRef?: Ref<HTMLInputElement>;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'className' | 'id'>;

// A labelled one-line text field.
export default function TextField({ label, hint, trailing, inputRef, ...inputProps }: TextFieldProps) {
	const inputId = useId();
	const hintId = useId();
	return (
		<div className={styles.field}>
			<label htmlFor={inputId} className={styles.label}>{label}</label>
			<div className={styles.row}>
				<input
					id={inputId}
					ref={inputRef}
					className={styles.input}
					aria-describedby={hint ? hintId : undefined}
					{...inputProps}
				/>
				{trailing}
			</div>
			{hint && <p id={hintId} className={styles.hint}>{hint}</p>}
		</div>
	);
}
