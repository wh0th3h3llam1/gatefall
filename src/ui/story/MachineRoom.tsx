'use client';

// The machine room: a sticky two-screen scene. Four held screens of text; the camera goes
// towers → lever as the section scrolls (A's useScrollStory, data-station / data-station-to).
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useSceneStore } from '../../state/sceneStore';
import { fmtInt } from '../lab/meaning';

const SCREENS: { text: string }[] = [
  { text: 'every marble here is a real player.' },
  { text: 'yellow ones pressed play again.' },
  { text: 'the brass cams are the odds, drawn from Flagsmith’s numbers.' },
  { text: 'when one is clearly ahead, the lever ships it.' },
];

export function MachineRoom() {
  const markers = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const lab = useSceneStore((s) => s.lab);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = Number((e.target as HTMLElement).dataset.i);
          setActive(i);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    markers.current.forEach((m) => m && io.observe(m));
    return () => io.disconnect();
  }, []);

  return (
    <section id="machine-room" className="st-room on-field" data-ink="field" data-story-section data-station="towers" data-station-to="lever" data-story-start="top top" data-story-end="bottom bottom" aria-labelledby="room-title">
      <h2 id="room-title" className="sr-only">
        The machine room
      </h2>
      <div className="st-room-sticky">
        <div className="st-room-panel">
          <p key={active} className="st-room-text st-swap" aria-live="polite">
            {SCREENS[active].text}
          </p>
          {lab ? (
            <p className="st-room-counts tnum">
              Scorecard {fmtInt(lab.control.n)} players, {fmtInt(lab.control.conv)} replayed · Near miss {fmtInt(lab.variant.n)} players,{' '}
              {fmtInt(lab.variant.conv)} replayed
            </p>
          ) : null}
          {active === SCREENS.length - 1 ? (
            <Link href="/lab" className="btn-fork st-room-cta">
              Open the lab
            </Link>
          ) : null}
        </div>
      </div>
      <div className="st-room-markers" aria-hidden="true">
        {SCREENS.map((_, i) => (
          <div key={i} data-i={i} ref={(el) => void (markers.current[i] = el)} className="st-room-marker" />
        ))}
      </div>
    </section>
  );
}
