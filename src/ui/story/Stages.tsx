'use client';

// How it works (M7). Desktop: the section pins (pinStages) and scrolling walks four stages; each
// stage moves the camera (sceneStore.station) and swaps the plain explanation and the real Flagsmith
// call. Reduced motion or < 768 px: no pin, the four stages stack as plain blocks.
// Stages map to STAGE_STATIONS (flag → gate, metric → split, split → towers, ship → lever). The section
// holds storyProgress at "gate" (data-station-to="gate") so the station drives the camera while pinned.
import { useLenis } from 'lenis/react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PublicConfig } from '../../contracts/api';
import { STAGE_STATIONS } from '../../contracts/stations';
import { useReducedMotion } from '../../motion/useReducedMotion';
import { sceneActions } from '../../state/sceneStore';
import { getConfig } from '../api';
// A's helper: swap to '@/motion/pinStages' when A's M7 merges (same exports)
import { pinStages, stageScrollY } from './pinStages';

export const STAGES = [
  { name: 'The flag', text: 'One flag, end_screen, holds two end screens: a plain scorecard, or a replay of the marble you almost saved.' },
  { name: 'The metric', text: 'Pressing Play again sends a replay event. That is what we measure.' },
  { name: 'The split', text: 'Flagsmith sends half of players to each screen and counts replays in each group.' },
  { name: 'The ship', text: 'When one screen clearly wins, one call rolls it out to everyone.' },
] as const;

const NARROW = '(max-width: 767px)';
const noop = () => () => {};
function subscribeNarrow(cb: () => void) {
  const mq = window.matchMedia(NARROW);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** The real call behind each stage, with the names from /api/config. */
function callFor(stage: number, cfg: PublicConfig | null): { code: string; note: string } {
  const flag = cfg?.flag.name ?? 'end_screen';
  const control = cfg?.flag.control ?? 'scorecard';
  const variant = cfg?.flag.variant ?? 'near_miss';
  const metric = cfg?.metrics.primary ?? 'replay';
  switch (stage) {
    case 0:
      return {
        code: `getExperimentFlag("${flag}")\n// → "${control}"  control\n// → "${variant}"  variant`,
        note: 'Read once, at the first end screen. That read records the exposure.',
      };
    case 1:
      return {
        code: `trackEvent("${metric}")`,
        note: `Primary metric: ${metric}, counted once per player.`,
      };
    case 2:
      return {
        code: `GET experiments/{id}/results/\n// ${control} 50% · ${variant} 50%`,
        note: 'Replay rate per group, with the chance that the variant wins.',
      };
    default:
      return {
        code: `POST experiments/{id}/complete/\n{"rollout_decision":"variant"}`,
        note: `Everyone then gets "${variant}" from the same flag.`,
      };
  }
}

function FlagsmithCard({ stage, cfg }: { stage: number; cfg: PublicConfig | null }) {
  const c = callFor(stage, cfg);
  return (
    <figure className="st-flagcard" data-ui data-testid="flagsmith-card">
      <figcaption className="st-flagcard-title">In Flagsmith</figcaption>
      <pre key={stage} className="st-flagcard-code st-swap">
        <code>{c.code}</code>
      </pre>
      <p className="st-flagcard-note">{c.note}</p>
    </figure>
  );
}

function Tick() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8.5l3.2 3L13 4.5" />
    </svg>
  );
}

export function Stages() {
  const [stage, setStage] = useState(0);
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const reduced = useReducedMotion();
  const narrow = useSyncExternalStore(subscribeNarrow, () => window.matchMedia(NARROW).matches, () => true);
  const pinned = hydrated && !reduced && !narrow;
  const pinRef = useRef<HTMLDivElement>(null);
  const blocks = useRef<(HTMLElement | null)[]>([]);
  const lenis = useLenis();

  useEffect(() => {
    let live = true;
    getConfig()
      .then((c) => live && setCfg(c))
      .catch(() => {
        /* the card shows the contract names */
      });
    return () => {
      live = false;
    };
  }, []);

  // Pinned: scroll position → stage → camera station
  useEffect(() => {
    const el = pinRef.current;
    if (!pinned || !el) return;
    return pinStages(el, STAGES.length, (i) => {
      setStage(i);
      sceneActions.setStation(STAGE_STATIONS[i]);
    });
  }, [pinned]);

  // Stacked: the block in the middle of the viewport sets the station
  useEffect(() => {
    if (pinned || !hydrated) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          const i = Number((e.target as HTMLElement).dataset.i);
          setStage(i);
          sceneActions.setStation(STAGE_STATIONS[i]);
        }
      },
      { rootMargin: '-45% 0px -45% 0px' },
    );
    blocks.current.forEach((b) => b && io.observe(b));
    return () => io.disconnect();
  }, [pinned, hydrated]);

  const goTo = useCallback(
    (i: number) => {
      let y: number;
      if (pinned) {
        const el = pinRef.current;
        if (!el) return;
        y = stageScrollY(el, STAGES.length, i);
      } else {
        const b = blocks.current[i];
        if (!b) return;
        y = b.getBoundingClientRect().top + window.scrollY - 80;
      }
      if (lenis) lenis.scrollTo(y, { duration: 0.9 });
      else window.scrollTo({ top: y, behavior: reduced ? 'auto' : 'smooth' });
    },
    [pinned, lenis, reduced],
  );

  return (
    <section
      id="how-it-works"
      className="st-stages"
      data-mode={pinned ? 'pin' : 'stack'}
      data-story-block
      data-story-section
      data-station="gate"
      data-station-to="gate"
      data-attract="true"
      data-testid="stages"
      aria-labelledby="stages-title"
    >
      <div ref={pinRef} className="st-stages-pin">
        <div className="st-stages-left">
          <h2 id="stages-title" className="st-stages-title">
            How it works
          </h2>
          {pinned ? (
            <>
              <div className="st-progress" role="progressbar" aria-label="How it works" aria-valuemin={1} aria-valuemax={STAGES.length} aria-valuenow={stage + 1} aria-valuetext={STAGES[stage].name}>
                <span className="st-progress-fill" style={{ transform: `scaleX(${(stage + 1) / STAGES.length})` }} />
              </div>
              <ol className="st-steps" data-testid="stage-list">
                {STAGES.map((s, i) => (
                  <li key={s.name}>
                    <button
                      type="button"
                      className="st-step"
                      data-state={i < stage ? 'done' : i === stage ? 'current' : 'next'}
                      aria-current={i === stage ? 'step' : undefined}
                      onClick={() => goTo(i)}
                    >
                      <span className="st-step-mark" aria-hidden="true">
                        {i < stage ? <Tick /> : null}
                      </span>
                      {s.name}
                    </button>
                  </li>
                ))}
              </ol>
              <p key={stage} className="st-step-text st-swap" aria-live="polite" data-testid="stage-text">
                {STAGES[stage].text}
              </p>
            </>
          ) : null}
        </div>
        {pinned ? (
          <div className="st-stages-right">
            <FlagsmithCard stage={stage} cfg={cfg} />
          </div>
        ) : null}
      </div>

      {pinned ? null : (
        <ol className="st-stack" data-testid="stage-stack">
          {STAGES.map((s, i) => (
            <li key={s.name} ref={(el) => void (blocks.current[i] = el)} data-i={i} className="st-stack-block">
              <h3 className="st-stack-name">{s.name}</h3>
              <p className="st-stack-text">{s.text}</p>
              <FlagsmithCard stage={i} cfg={cfg} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
