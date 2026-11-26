import type { Metadata, Viewport } from 'next';
import { Figtree, League_Spartan } from 'next/font/google';
import { Providers } from '@/ui/Providers';
import './globals.css';

const display = League_Spartan({ variable: '--font-display', subsets: ['latin'], weight: ['700'], display: 'swap' });
const text = Figtree({ variable: '--font-text', subsets: ['latin'], weight: ['400', '600'], display: 'swap' });

export const metadata: Metadata = {
  title: 'gatefall',
  description: 'A 45-second marble machine where you are the feature flag. Every run is part of a live Flagsmith A/B test.',
};

export const viewport: Viewport = { themeColor: '#0d2a1c' };

// Swaps html.js-pending for html.js before first paint, so CSS can gate the load sequence on JS.
const JS_FLAG = "document.documentElement.classList.replace('js-pending','js')";

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} js-pending`} suppressHydrationWarning>
      <head>
        <script
          type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: JS_FLAG }}
        />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
