'use client';

import { useEffect, useRef } from 'react';
import { ArrowsDownUp, CaretDown, Check } from '@phosphor-icons/react';
import { useClosingTransition } from '@/lib/hooks/useClosingTransition';
import { useDisclosure } from '@/lib/hooks/useDisclosure';
import styles from './SortMenu.module.css';

type SortMenuOption<T extends string> = {
	id: T;
	label: string;
};

type SortMenuProps<T extends string> = {
	// Accessible name for the menu itself, e.g. "Sort watchlist".
	label: string;
	options: SortMenuOption<T>[];
	selected: T;
	onChange: (id: T) => void;
};

export default function SortMenu<T extends string>({ label, options, selected, onChange }: SortMenuProps<T>) {
	const { isOpen, isClosing, isShown, close, closed, toggle } = useDisclosure();
	const containerRef = useRef<HTMLDivElement>(null);
	const menuRef = useRef<HTMLDivElement>(null);
	const closingProps = useClosingTransition(menuRef, isClosing, closed);

	// Outside click only — Escape is handled locally on the trigger below,
	// since nothing here forces focus into the popup, so a second
	// document-level listener isn't needed for that case.
	useEffect(() => {
		if (!isOpen) return;
		const handlePointerDown = (e: PointerEvent) => {
			if (containerRef.current && !containerRef.current.contains(e.target as Node)) close();
		};
		document.addEventListener('pointerdown', handlePointerDown);
		return () => document.removeEventListener('pointerdown', handlePointerDown);
	}, [isOpen, close]);

	const selectedOption = options.find(option => option.id === selected);

	return (
		<div className={styles.container} ref={containerRef}>
			<button
				type="button"
				className={styles.trigger}
				aria-haspopup="menu"
				aria-expanded={isOpen}
				onClick={toggle}
				onKeyDown={e => {
					if (e.key === 'Escape' && isOpen) {
						e.preventDefault();
						close();
					}
				}}
			>
				<ArrowsDownUp size={16} weight="bold" aria-hidden="true" />
				<span>{selectedOption?.label}</span>
				<CaretDown size={12} weight="bold" aria-hidden="true" />
			</button>
			{isShown && (
				<div
					ref={menuRef}
					role="menu"
					aria-label={label}
					className={styles.menu}
					{...closingProps}
				>
					{options.map(option => (
						<button
							key={option.id}
							type="button"
							role="menuitemradio"
							aria-checked={option.id === selected}
							className={styles.option}
							onClick={() => {
								onChange(option.id);
								close();
							}}
						>
							<span>{option.label}</span>
							{option.id === selected && <Check size={14} weight="bold" aria-hidden="true" />}
						</button>
					))}
				</div>
			)}
		</div>
	);
}
