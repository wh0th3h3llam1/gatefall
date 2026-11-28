'use client';

// site_banner: a slim notice above the nav, live from the remote flags. Dismissing hides that text
// for this browser; a new text shows again.
import { useState } from 'react';
import { useRemoteFlags } from '../demo/useRemoteFlags';

const KEY = 'gf.bannerDismissed';

export function SiteBanner() {
  const { banner } = useRemoteFlags();
  // read once on the client; during hydration the banner is the server's (none), so this never mismatches
  const [dismissed, setDismissed] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null; // storage blocked: the banner shows
    }
  });
  const text = banner?.trim();
  if (!text || dismissed === text) return null;
  const onClose = () => {
    setDismissed(text);
    try {
      localStorage.setItem(KEY, text);
    } catch {
      /* storage blocked: hidden for this page view */
    }
  };
  return (
    <div className="st-banner" role="region" aria-label="Notice" data-testid="site-banner">
      <p className="st-banner-text">{text}</p>
      <button type="button" className="st-banner-close" onClick={onClose} aria-label="Dismiss notice">
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3 3l10 10M13 3L3 13" />
        </svg>
      </button>
    </div>
  );
}
