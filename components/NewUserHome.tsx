import FilmSearchPanel from './FilmSearchPanel';
import PageHeading from './PageHeading';

// The landing page for a first-time visitor — someone with nothing on
// their watchlist yet. Rendered at '/' by app/page.tsx's dispatcher,
// alongside (never together with) ReturningUserHome.
export default function NewUserHome() {
	return (
		<>
			<PageHeading title="Tell us a film you like" subtitle="We’ll suggest other films you might like" />
			<FilmSearchPanel variant="inline" />
		</>
	);
}
