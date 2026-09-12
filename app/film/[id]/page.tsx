import { redirect } from 'next/navigation';

export default async function FilmPage({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	redirect(`/film/${id}/theme`);
}
