import Link from 'next/link';
import { SiteBanner } from './SiteBanner';

/** The fixed top: the site_banner (when set) above a plain bar of wordmark, three links and one action. */
export function Nav() {
  return (
    <div className="st-top" data-nav>
      <SiteBanner />
      <header className="st-nav">
        <Link href="/" className="st-nav-mark" aria-label="gatefall, home">
          gatefall
        </Link>
        <nav aria-label="Main" className="st-nav-links">
          <a href="#how-it-works">How it works</a>
          <a href="#live-results">Live results</a>
          <Link href="/lab">Lab</Link>
        </nav>
        <Link href="/play" className="btn-fork st-nav-play">
          Play a run
        </Link>
      </header>
    </div>
  );
}
