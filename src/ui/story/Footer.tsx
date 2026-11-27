import Link from 'next/link';

const LETTERS = 'GATEFALL'.split('');
// block heights, 60–100% of the band, like marbles stacked in bins
const HEIGHTS = [86, 100, 72, 94, 64, 88, 100, 78];

export function Footer() {
  return (
    <footer className="st-footer on-field" data-ink="field" data-opaque="true">
      <p className="st-mark" aria-label="gatefall">
        {LETTERS.map((l, i) => (
          <span key={i} className="st-mark-block" style={{ height: `${HEIGHTS[i]}%` }} aria-hidden="true">
            {l}
          </span>
        ))}
      </p>
      <nav className="st-foot-links" aria-label="Footer">
        <ul>
          <li><Link href="/play">Play</Link></li>
          <li><Link href="/lab">Lab</Link></li>
          <li><a href="#how-it-works">How it works</a></li>
        </ul>
        <ul>
          <li><a href="https://github.com/wh0th3h3llam1/gatefall">GitHub repo</a></li>
          <li><a href="https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent">Flagsmith Experimentation docs</a></li>
        </ul>
      </nav>
      <p className="st-credit">Built for Toggle Wars with Flagsmith Experimentation. Fonts: League Spartan, Figtree (OFL).</p>
      <div className="st-foot-last">
        <p>© 2026</p>
        <Link href="/play" className="btn-fork">
          Play
        </Link>
      </div>
    </footer>
  );
}
