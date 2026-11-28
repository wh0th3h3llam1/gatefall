'use client';
// DEV-ONLY scene harness. Owner: Agent A. Not linked from any page.
// Mount it from a dev route (Lead/B: app/dev/scene/page.tsx → `export { default } from '@/scene/SceneHarness'`).
// Everything here drives the STUB engine and stub stores in ./_stubs.ts — simulated, labelled in the UI.
//   ?view=controls (default)  a fixed canvas with a control rail
//   ?view=story               five tall sections driving the story camera (Lenis + ScrollTrigger)
//   ?tier=low|high  ?motion=reduce  ?webgl=0
import '@/styles/tokens.css';
import '@/styles/motif.css';
import '@/styles/motion.css';
import './harness.css';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type { LabSceneData, NearMiss, SceneMode, SceneState, ShipState, Station } from '@/contracts/types';
import { STORY_ORDER } from '@/contracts/stations';
import { SmoothScroll } from '@/motion/SmoothScroll';
import { useScrollStory } from '@/motion/scrollStory';
import { reveal } from '@/motion/reveal';
import { pinStages, stageScrollY } from '@/motion/pinStages';
import { isStageLocked } from '@/motion/stageLock';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useSceneStore } from './deps';
import { flip, startStubLoop, useGameStore } from './_stubs';
import { ForkMark } from './ForkMark';
import { STATION_POSES, rigState } from './cameraRig';
import { StageOrPoster } from './StageOrPoster';

const LAB_PRESETS: Record<string, LabSceneData | null> = {
  none: null,
  // tests/fixtures/results.sim.json, primary metric 539 (simulation env, scripted identities)
  sim: {
    source: 'sim',
    control: { n: 96, conv: 34 },
    variant: { n: 64, conv: 23 },
    chanceToWin: { control: 0.4735, near_miss: 0.5265 },
    winner: null,
    shipped: null,
  },
  // invented, for the k > 1 label and a clear winner (SIMULATED)
  large: {
    source: 'sim',
    control: { n: 912, conv: 301 },
    variant: { n: 884, conv: 389 },
    chanceToWin: { control: 0.01, near_miss: 0.99 },
    winner: 'near_miss',
    shipped: null,
  },
};

const DEMO_NEAR_MISS: NearMiss = {
  kind: 'late',
  marbleId: 12,
  gate: 'B',
  marginMs: 140,
  caption: 'Late by 0.14 s at gate B',
  trace: { fromT: 10, toT: 12.4 },
};

const set = (p: Partial<SceneState>) => useSceneStore.setState(p);

function useView() {
  return useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('view') ?? 'controls',
    () => 'controls',
  );
}

// ---------------------------------------------------------------------------------------------------
function Controls() {
  const st = useSceneStore();
  const [preset, setPreset] = useState('none');
  const score = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = useGameStore.getState().snapshot;
      if (score.current)
        score.current.textContent = `t ${s.t.toFixed(1)} · ${s.count} marbles · A ${s.gates.A} · B ${s.gates.B} · score ${s.score}`;
    }, 200);
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,select,textarea')) return;
      if (e.key === 'f' || e.key === 'ArrowLeft') flip('A', 'key');
      if (e.key === 'j' || e.key === 'ArrowRight') flip('B', 'key');
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  const lab = (k: string) => {
    setPreset(k);
    set({ lab: LAB_PRESETS[k] });
  };
  return (
    <aside className="hx-rail" aria-label="Scene harness controls">
      <p className="hx-flag">Dev harness · stub engine and stores (simulated)</p>
      <fieldset>
        <legend>Mode</legend>
        {(['story', 'play', 'endscreen', 'lab'] as SceneMode[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={st.mode === m}
            onClick={() => set({ mode: m, replay: m === 'endscreen' ? st.replay : null })}
          >
            {m}
          </button>
        ))}
      </fieldset>
      <fieldset>
        <legend>Station (slider / Lab focus)</legend>
        {STORY_ORDER.map((s) => (
          <button key={s} type="button" aria-pressed={st.station === s} onClick={() => set({ station: s as Station })}>
            {s}
          </button>
        ))}
      </fieldset>
      <label>
        storyProgress {st.storyProgress.toFixed(2)}
        <input
          type="range"
          min={0}
          max={1}
          step={0.005}
          value={st.storyProgress}
          onChange={(e) => set({ storyProgress: Number(e.target.value) })}
        />
      </label>
      <fieldset>
        <legend>Engine</legend>
        <button type="button" onClick={() => flip('A', 'pointer')}>
          flip A (F)
        </button>
        <button type="button" onClick={() => flip('B', 'pointer')}>
          flip B (J)
        </button>
        <button type="button" onClick={() => useGameStore.getState().engine.start()}>
          start run
        </button>
        <button type="button" onClick={() => useGameStore.getState().engine.startAttract()}>
          attract
        </button>
        <span ref={score} className="hx-mono" />
      </fieldset>
      <fieldset>
        <legend>Tier / motion</legend>
        <button type="button" aria-pressed={st.quality === 'high'} onClick={() => set({ quality: 'high' })}>
          high
        </button>
        <button type="button" aria-pressed={st.quality === 'low'} onClick={() => set({ quality: 'low' })}>
          low
        </button>
        <span>reduced: {String(st.reducedMotion)} (?motion=reduce)</span>
      </fieldset>
      <fieldset>
        <legend>Lab data</legend>
        {Object.keys(LAB_PRESETS).map((k) => (
          <button key={k} type="button" aria-pressed={preset === k} onClick={() => lab(k)}>
            {k}
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            const cur = useSceneStore.getState().lab ?? LAB_PRESETS.sim!;
            set({
              lab: {
                ...cur,
                control: { n: cur.control.n + 6, conv: cur.control.conv + 2 },
                variant: { n: cur.variant.n + 7, conv: cur.variant.conv + 4 },
              },
            });
          }}
        >
          +players
        </button>
      </fieldset>
      <fieldset>
        <legend>Ship</legend>
        {(['idle', 'confirming', 'shipping', 'shipped', 'error'] as ShipState[]).map((s) => (
          <button
            key={s}
            type="button"
            aria-pressed={st.ship === s}
            onClick={() => {
              const lab = useSceneStore.getState().lab;
              set({
                ship: s,
                lab:
                  lab && s === 'shipped'
                    ? { ...lab, shipped: lab.winner ?? 'near_miss' }
                    : lab && { ...lab, shipped: null },
              });
            }}
          >
            {s}
          </button>
        ))}
        <label>
          lever {st.leverProgress.toFixed(2)}
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={st.leverProgress}
            onChange={(e) => set({ leverProgress: Number(e.target.value) })}
          />
        </label>
      </fieldset>
      <fieldset>
        <legend>End screen</legend>
        <button type="button" onClick={() => set({ mode: 'endscreen', replay: { ...DEMO_NEAR_MISS } })}>
          near-miss replay (gate B)
        </button>
        <button
          type="button"
          onClick={() =>
            set({ mode: 'endscreen', replay: { ...DEMO_NEAR_MISS, gate: 'A', caption: 'Late by 0.09 s at gate A' } })
          }
        >
          replay gate A
        </button>
        <button type="button" onClick={() => set({ mode: 'endscreen', replay: null })}>
          scorecard
        </button>
      </fieldset>
      <p className="hx-motif">
        <button type="button" className="btn-fork">
          Play a run
        </button>{' '}
        <button type="button" className="btn-fork btn-fork--ink btn-fork--small">
          Ship
        </button>
      </p>
      <p className="hx-motif">
        <ForkMark size={40} /> <ForkMark size={40} variant="left" /> <ForkMark size={40} variant="right" />
      </p>
      <ul className="fork-bullet">
        <li>fork bullet</li>
        <li>second item</li>
      </ul>
    </aside>
  );
}

function ControlsView() {
  const replay = useSceneStore((s) => (s.mode === 'endscreen' ? s.replay : null));
  return (
    <div className="hx-root hx-field">
      <div className="hx-canvas">
        <StageOrPoster />
      </div>
      {replay ? <p className="hx-caption">{replay.caption}</p> : null}
      <Controls />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------
const STORY_COPY: Record<Station, string> = {
  hopper: 'gatefall',
  gate: 'you are the gate',
  split: 'half the players see the near miss',
  towers: 'every marble here is a real player',
  lever: 'when one is clearly ahead, the lever ships it',
};

function StoryView() {
  const r0 = useRef<HTMLElement>(null);
  const r1 = useRef<HTMLElement>(null);
  const r2 = useRef<HTMLElement>(null);
  const r3 = useRef<HTMLElement>(null);
  const refs = useMemo<RefObject<HTMLElement | null>[]>(() => [r0, r1, r2, r3], []);
  const main = useRef<HTMLElement>(null);
  useScrollStory(refs);
  useEffect(() => {
    set({ mode: 'story', attract: true, lab: LAB_PRESETS.sim });
    return reveal(main.current);
  }, []);
  return (
    <SmoothScroll>
      <div className="hx-story-canvas hx-field">
        <ForkMark variant="giant" className="fork-giant" />
        <StageOrPoster />
      </div>
      <main ref={main} className="hx-story">
        <p className="hx-flag hx-flag--fixed">Dev harness · story camera · stub engine (simulated)</p>
        <section ref={r0} data-station="hopper" className="hx-sec hx-hero">
          <h1 className="hx-h1 lines">
            <span className="line">
              <span data-line>gatefall</span>
            </span>
          </h1>
          <p data-load>
            A 45-second marble machine where you are the feature flag. Every run is part of a live A/B test.
          </p>
        </section>
        <section ref={r1} data-station="gate" className="hx-sec hx-split">
          <h2 data-reveal>{STORY_COPY.gate}</h2>
        </section>
        <section ref={r2} data-station="split" className="hx-sec hx-split">
          <h2 data-reveal>{STORY_COPY.split}</h2>
        </section>
        <section
          ref={r3}
          data-station="towers"
          data-station-to="lever"
          data-story-start="top top"
          data-story-end="bottom bottom"
          className="hx-sec hx-room"
        >
          <div className="hx-sticky">
            <h2 data-reveal>{STORY_COPY.towers}</h2>
            <p>{STORY_COPY.lever}</p>
          </div>
        </section>
        <section className="hx-sec hx-end">
          <p>end of story</p>
        </section>
      </main>
      <ProgressReadout />
    </SmoothScroll>
  );
}

function ProgressReadout() {
  const p = useSceneStore((s) => s.storyProgress);
  return (
    <p className="hx-readout" aria-live="off">
      storyProgress {p.toFixed(3)} · {STORY_ORDER[Math.round(p * 4)]}
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------
// QA capture (dev only): render one frame synchronously, copy the WebGL canvas (optionally onto the field
// colour), and POST it to a local receiver the developer runs. DOM overlays (labels, rail) are not included.
async function capture(
  name: string,
  opts: { bg?: string | null; type?: string; quality?: number; endpoint?: string } = {},
) {
  const gl = document.querySelector<HTMLCanvasElement>('[data-testid="stage"] canvas');
  if (!gl) throw new Error('no canvas');
  const r3f = (window as Window & { __gfR3F?: { advance: (ms: number) => void } }).__gfR3F;
  r3f?.advance(performance.now());
  const c = document.createElement('canvas');
  c.width = gl.width;
  c.height = gl.height;
  const g = c.getContext('2d')!;
  if (opts.bg !== null) {
    g.fillStyle = opts.bg ?? '#111315';
    g.fillRect(0, 0, c.width, c.height);
  }
  g.drawImage(gl, 0, 0);
  const dataUrl = c.toDataURL(opts.type ?? 'image/png', opts.quality ?? 0.92);
  const res = await fetch(opts.endpoint ?? 'http://127.0.0.1:3199/', {
    method: 'POST',
    body: JSON.stringify({ name, dataUrl }),
  });
  return res.text();
}

export default function SceneHarness() {
  const view = useView();
  useEffect(() => startStubLoop(), []);
  useEffect(() => {
    // scripted QA: window.__gfHarness.set({ mode: 'lab' }) etc.
    (window as Window & { __gfHarness?: unknown }).__gfHarness = {
      set,
      get: () => useSceneStore.getState(),
      game: () => useGameStore.getState(),
      presets: LAB_PRESETS,
      nearMiss: DEMO_NEAR_MISS,
      ScrollTrigger,
      gsap,
      rig: rigState,
      poses: STATION_POSES,
      capture,
      pinStages,
      stageScrollY,
      isStageLocked,
    };
  }, []);
  useEffect(() => {
    document.documentElement.classList.add('js');
  }, []);
  return view === 'story' ? <StoryView /> : <ControlsView />;
}
