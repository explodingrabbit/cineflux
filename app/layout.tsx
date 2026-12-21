import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";
import FilmCacheSweep from "@/components/FilmCacheSweep";
import FilmHeaderBar from "@/components/FilmHeaderBar";
import Footer from "@/components/Footer";
import { AuthProvider } from "@/lib/cognito/client";
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from "@/lib/site-metadata";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

// No canonical or og:url here: every page would inherit them.
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  openGraph: {
    siteName: SITE_NAME,
    locale: "en_AU",
    type: "website",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={plusJakartaSans.variable}>
        <AuthProvider>
          <FilmHeaderBar />
          {children}
          <Footer />
        </AuthProvider>
        <FilmCacheSweep />
      </body>
      <GoogleAnalytics gaId="G-4MF0M4JVG1" />
    </html>
  );
}
