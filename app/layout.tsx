// Scaffold placeholder by the Lead. Owner: Agent B (see 03_AGENT_FRONTEND.md T2).
import type { Metadata, Viewport } from 'next';
import { Figtree, League_Spartan } from 'next/font/google';
import './globals.css';

const display = League_Spartan({ variable: '--font-display', subsets: ['latin'], weight: ['700'], display: 'swap' });
const text = Figtree({ variable: '--font-text', subsets: ['latin'], weight: ['400', '600'], display: 'swap' });

export const metadata: Metadata = {
  title: 'gatefall',
  description: 'A 45-second marble machine where you are the feature flag. Every run is part of a live Flagsmith A/B test.',
};

export const viewport: Viewport = { themeColor: '#0d2a1c' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable}`}>
      <body>{children}</body>
    </html>
  );
}
