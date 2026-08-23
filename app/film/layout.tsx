import type { ReactNode } from 'react';
import FilmHeaderBar from '@/components/FilmHeaderBar';

export default function FilmLayout({ children }: { children: ReactNode }) {
	return (
		<>
			<FilmHeaderBar />
			{children}
		</>
	);
}
