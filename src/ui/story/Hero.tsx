'use client';

import Link from 'next/link';
import { useDemoEnabled } from '../demo/useRemoteFlags';

export const HERO_TITLE = 'A marble game that runs a real A/B test on Flagsmith.';
export const HERO_SUB = 'Flagsmith picks which end screen each player sees. We count who plays again, then ship the winner.';

/** "Run the demo" shows only when the demo client exists and demo_mode is on. */
export function DemoLink({ className }: { className?: string }) {
  const enabled = useDemoEnabled();
  if (!enabled) return null;
  return (
    <Link href="/play?demo=1" className={className} data-testid="run-demo">
      Run the demo
    </Link>
  );
}

export function Hero() {
  const demo = useDemoEnabled();
  return (
    <section className="st-hero" data-story-block data-story-section data-station="hopper" data-attract="true" aria-labelledby="hero-title">
      <h1 id="hero-title" className="st-hero-title" data-testid="hero-title">
        {HERO_TITLE}
      </h1>
      <div className="st-hero-foot">
        <p className="st-hero-sub" data-testid="hero-sub">
          {HERO_SUB}
        </p>
        <div className="st-hero-actions">
          <DemoLink className="btn-fork" />
          <Link href="/play" className={demo ? 'btn-fork st-btn-2' : 'btn-fork'} data-testid="play-run">
            Play a run
          </Link>
        </div>
      </div>
    </section>
  );
}
