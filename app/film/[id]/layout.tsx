import type { ReactNode } from 'react';
import FilmDetailsLayout from './FilmDetailsLayout';

export default function FilmLayout({ children }: { children: ReactNode }) {
	return <FilmDetailsLayout>{children}</FilmDetailsLayout>;
}
