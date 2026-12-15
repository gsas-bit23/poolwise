import type { Metadata, Viewport } from 'next';
import { Overpass, Overpass_Mono } from 'next/font/google';
import type { ReactNode } from 'react';
import { Footer, Header } from '../components/Chrome.tsx';
import { MOTION_FLAG } from '../components/motion.ts';
import { SITE_URL } from '../site.ts';
import './globals.css';

const sans = Overpass({ subsets: ['latin'], variable: '--font-sans' });
const mono = Overpass_Mono({ subsets: ['latin'], variable: '--font-mono' });

const title = 'Poolwise: find the right Solana pool';
const description = 'Send a Solana coin to the Telegram bot. It picks the best pool to trade in and warns you about the traps.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: title, template: '%s | Poolwise' },
  description,
  icons: { icon: '/icon.svg' },
  openGraph: { title, description, type: 'website', siteName: 'Poolwise', images: [{ url: '/og.png', width: 1200, height: 630, alt: 'Poolwise. Find the right pool. Skip the traps.' }] },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
};
export const viewport: Viewport = { themeColor: '#0A6C95', colorScheme: 'light' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: MOTION_FLAG }} /></head>
      <body><a className="skip" href="#main">Skip to content</a><Header />{children}<Footer /></body>
    </html>
  );
}
