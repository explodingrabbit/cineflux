'use client';

import { CheckIcon } from '@phosphor-icons/react';
import Button from './Button';
import ProviderLogo from './ProviderLogo';
import styles from './ProviderChip.module.css';

type ProviderChipProps = {
	name: string;
	logoPath: string | null;
	count: number;
	selected: boolean;
	// True while the provider filter itself is off — the pick is still shown
	// (and still toggleable, since turning it off doesn't forget anything),
	// just visually muted to match the rest of the section (see
	// ProviderFilterPanel.module.css's own opacity treatment).
	disabled?: boolean;
	onToggle: () => void;
};

export default function ProviderChip({ name, logoPath, count, selected, disabled, onToggle }: ProviderChipProps) {
	return (
		<Button
			size="sm"
			isActive={selected}
			disabled={disabled}
			onClick={onToggle}
			icon={
				<span className={`${styles.tile} ${selected ? styles.tileSelected : ''}`}>
					{selected
						? <CheckIcon size={10} weight="bold" aria-hidden="true" />
						: <ProviderLogo name={name} logoPath={logoPath} size={18} className={styles.tileLogo} />}
				</span>
			}
		>
			{name}
			<span className={`${styles.count} ${selected ? styles.countActive : ''}`}>{count}</span>
		</Button>
	);
}
