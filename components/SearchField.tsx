'use client';

import { useId } from 'react';
import { MagnifyingGlass, X } from '@phosphor-icons/react';
import styles from './SearchField.module.css';

type SearchFieldProps = {
	// Visually hidden — the field has no visible label of its own (it sits
	// inline in a toolbar), so this is for screen readers only.
	label: string;
	value: string;
	onChange: (value: string) => void;
	placeholder?: string;
};

export default function SearchField({ label, value, onChange, placeholder }: SearchFieldProps) {
	const id = useId();

	return (
		<div className={styles.wrapper}>
			<MagnifyingGlass size={16} weight="bold" className={styles.icon} aria-hidden="true" />
			<label htmlFor={id} className={styles.srOnly}>{label}</label>
			<input
				id={id}
				type="text"
				autoComplete="off"
				value={value}
				onChange={e => onChange(e.target.value)}
				onKeyDown={e => {
					if (e.key === 'Escape' && value) onChange('');
				}}
				placeholder={placeholder}
				className={styles.input}
			/>
			{value && (
				<button
					type="button"
					className={styles.clearButton}
					aria-label={`Clear ${label.toLowerCase()}`}
					onClick={() => onChange('')}
				>
					<X size={14} weight="bold" aria-hidden="true" />
				</button>
			)}
		</div>
	);
}
