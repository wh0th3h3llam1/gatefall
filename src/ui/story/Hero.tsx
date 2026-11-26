'use client';

import Link from 'next/link';
import { useGameStore } from '../../game/store';
import { MachineView2D } from '../play/MachineView2D';

const FOLDERS = [
  // back to front; the front folder (Play) is yellow and holds the button
  { label: 'Ship it', href: '#machine-room', x: '76%' },
  { label: 'Live results', href: '#so-far', x: '57%' },
  { label: 'The test', href: '#the-test', x: '38%' },
  { label: 'How it works', href: '#how-it-works', x: '19%' },
] as const;

/** The giant Fork (UI_SPEC §5.1): stem plus two quarter-arcs, cropped by the right edge. */
function GiantFork() {
  return (
    <svg className="st-fork" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" aria-hidden="true">
      <path d="M12 24 V14" />
      <path d="M12 14 C12 9 6 8 4 2" />
      <path d="M12 14 C12 9 18 8 20 2" />
    </svg>
  );
}

export function Hero() {
  const engine = useGameStore((s) => s.engine);
  return (
    <section className="st-hero on-field" data-ink="field" data-station="hopper" data-attract="true" aria-labelledby="hero-title">
      <GiantFork />
      <div className="st-hero-machine" aria-hidden="true">
        {engine ? <MachineView2D engine={engine} insetTop={0} insetBottom={0} className="st-hero-canvas" /> : null}
      </div>
      <div className="st-hero-copy">
        <h1 id="hero-title" className="st-hero-title">
          gatefall
        </h1>
        <p className="st-hero-sentence">
          A 45-second marble machine where you are the feature flag. Every run is part of a live A/B test.
        </p>
      </div>
      <nav className="st-folders" aria-label="Chapters">
        {FOLDERS.map((f, i) => (
          <a key={f.href} href={f.href} aria-label={f.label} className="st-folder" style={{ ['--i' as string]: i, ['--tab-x' as string]: f.x }}>
            <span className="st-tab">{f.label}</span>
          </a>
        ))}
        <div className="st-folder st-folder--front" style={{ ['--i' as string]: FOLDERS.length, ['--tab-x' as string]: '0%' }}>
          <Link href="/play" className="st-tab">
            Play
          </Link>
          <Link href="/play" className="btn-fork btn-fork--ink st-play-btn">
            Play a run
          </Link>
        </div>
      </nav>
    </section>
  );
}
