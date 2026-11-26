import Link from 'next/link';

/** Plain top bar: wordmark, three links, one action. Its ink follows the chapter (data-ink). */
export function Nav() {
  return (
    <header className="st-nav" data-nav data-ink="field">
      <Link href="/" className="st-nav-mark" aria-label="gatefall, home">
        gatefall
      </Link>
      <nav aria-label="Main" className="st-nav-links">
        <a href="#how-it-works">How it works</a>
        <a href="#the-test">The test</a>
        <Link href="/lab">Lab</Link>
      </nav>
      <Link href="/play" className="btn-fork st-nav-play">
        Play
      </Link>
    </header>
  );
}
