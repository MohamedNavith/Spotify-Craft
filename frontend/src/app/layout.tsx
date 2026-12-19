import type { Metadata, Viewport } from 'next';
import { Figtree } from 'next/font/google';
import SessionGate from '../components/SessionGate';
import './globals.css';

const figtree = Figtree({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-figtree',
  weight: 'variable',
});

export const metadata: Metadata = {
  title: 'Wavelength • Web player',
  description: 'Organize playlists, play local audio and explore music with Wavelength.',
  manifest: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/manifest.json`,
  icons: {
    icon: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/icon.svg`,
    shortcut: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/favicon.ico`,
    apple: `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/apple-touch-icon.png`,
  },
};

export const viewport: Viewport = {
  themeColor: '#121212',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`dark ${figtree.variable}`}>
      <body className={`${figtree.className} font-sans wl-shell w-full flex flex-col overflow-hidden`}>
        <link rel="preload" as="image" href={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/studio/mobile.webp'} media="(max-width:900px)" fetchPriority="high" />
        <link rel="preload" as="image" href={(process.env.NEXT_PUBLIC_BASE_PATH || '') + '/studio/0.webp'} media="(min-width:901px)" fetchPriority="high" />
        <SessionGate>{children}</SessionGate>
      </body>
    </html>
  );
}
