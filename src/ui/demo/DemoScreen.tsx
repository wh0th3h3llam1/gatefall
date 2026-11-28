'use client';

// /play?demo=1 (M7): the whole experiment loop, played by a bot, with every Flagsmith call listed.
// New player → Run starts → Run ends → End screen → Plays again → Results.
// Only the demo session (./demoApi) talks to Flagsmith here. The page's main client is never
// identified, exposed or tracked in demo mode, so the real players' experiment stays clean.
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { EndScreenVariant, RunResult } from '../../contracts/types';
import { RUN_SECONDS } from '../../contracts/types';
import { startLoop } from '../../game/loop';
import { initGameStore } from '../../game/store';
import type { Engine } from '../../game/engine';
import { StageOrPoster } from '../../scene/StageOrPoster';
import { sceneActions } from '../../state/sceneStore';
import { EndScreen } from '../EndScreen';
import { Hud } from '../play/Hud';
import { armCounts, fmtInt, fmtPct0, primaryOf } from '../lab/meaning';
import { createDemoSession, getRemoteFlags, IS_DEMO_STUB, type DemoCall, type LabResultsResponse } from './demoApi';
import '../play/play.css';
import './demo.css';

type Step = 'player' | 'start' | 'end' | 'screen' | 'again' | 'results';
export const DEMO_STEPS: { id: Step; text: string }[] = [
  { id: 'player', text: 'New player' },
  { id: 'start', text: 'Run starts' },
  { id: 'end', text: 'Run ends' },
  { id: 'screen', text: 'End screen' },
  { id: 'again', text: 'Plays again' },
  { id: 'results', text: 'Results' },
];
const END_SCREEN_MS = 3000;

class Cancelled extends Error {}

/** Pause, skip and cancel for one pass of the demo. */
function createControl() {
  let paused = false;
  let cancelled = false;
  let skip: (() => void) | null = null;
  const waiters = new Set<() => void>();
  return {
    get paused() {
      return paused;
    },
    get cancelled() {
      return cancelled;
    },
    setPaused(p: boolean) {
      paused = p;
      if (p) return;
      waiters.forEach((w) => w());
      waiters.clear();
    },
    cancel() {
      cancelled = true;
      skip?.();
      waiters.forEach((w) => w());
      waiters.clear();
    },
    skip() {
      skip?.();
    },
    onSkip(fn: (() => void) | null) {
      skip = fn;
    },
    check() {
      if (cancelled) throw new Cancelled();
    },
    async gate() {
      if (cancelled) throw new Cancelled();
      if (paused) await new Promise<void>((r) => waiters.add(r));
      if (cancelled) throw new Cancelled();
    },
  };
}
type Control = ReturnType<typeof createControl>;

/** Waits ms of unpaused time; Skip ends it early. */
function hold(ctl: Control, ms: number): Promise<void> {
  return new Promise((resolve) => {
    let left = ms;
    let last = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      if (!ctl.paused) left -= now - last;
      last = now;
      if (left <= 0 || ctl.cancelled) done();
    }, 50);
    const done = () => {
      window.clearInterval(id);
      ctl.onSkip(null);
      resolve();
    };
    ctl.onSkip(done);
  });
}

/** Plays one bot run at `speed`× and resolves with its result. Skip finishes the run at once. */
function botRun(ctl: Control, engine: Engine, runIndex: number, speed: number, botSeed: number): Promise<RunResult> {
  return new Promise((resolve) => {
    let stopLoop: (() => void) | null = null;
    let wasPaused = false;
    const off = engine.onEnd((r) => finish(r));
    const pauseWatch = window.setInterval(() => {
      if (ctl.paused && !wasPaused) {
        stopLoop?.();
        stopLoop = null;
      } else if (!ctl.paused && wasPaused) stopLoop = startLoop(engine, { speed });
      wasPaused = ctl.paused;
      if (ctl.cancelled) finish(null);
    }, 60);
    function finish(r: RunResult | null) {
      window.clearInterval(pauseWatch);
      off();
      stopLoop?.();
      stopLoop = null;
      ctl.onSkip(null);
      if (r) resolve(r);
    }
    ctl.onSkip(() => {
      // fast-forward: the countdown plus the run, in 20 s engine ticks
      for (let i = 0; i < 6 && engine.phase !== 'ended'; i++) engine.tick(RUN_SECONDS / 2);
    });
    sceneActions.setReplay(null);
    sceneActions.setMode('play');
    engine.start({ runIndex, bot: { seed: botSeed } });
    stopLoop = startLoop(engine, { speed });
  });
}

function CallRow({ c }: { c: DemoCall }) {
  return (
    <li className="dm-call" data-ok={c.ok} data-testid="demo-call">
      <span className="dm-call-kind">{c.kind === 'sdk' ? 'SDK' : 'Admin API'}</span>
      <code className="dm-call-code">{c.call}</code>
      <span className="dm-call-result">{c.result}</span>
      <span className="dm-call-ms tnum">{c.ms} ms</span>
    </li>
  );
}

function ResultsCard({ data, onAgain }: { data: LabResultsResponse | null; onAgain: () => void }) {
  const m = primaryOf(data);
  const n = armCounts(data);
  const rate = (k: 'control' | 'near_miss') => {
    const v = m?.variants.find((x) => x.key === k);
    return v && v.n > 0 ? `${fmtPct0(v.mean)}%` : 'collecting';
  };
  const ctw = m?.inference ? `${fmtPct0(m.inference.chanceToWin)}%` : 'not enough players yet';
  return (
    <section className="dm-results" data-testid="demo-results" aria-labelledby="dm-results-title">
      <h2 id="dm-results-title" className="dm-results-title">
        Results so far
      </h2>
      {data ? (
        <dl className="dm-results-list tnum">
          <div>
            <dt>Players</dt>
            <dd>{fmtInt(n.control + n.near_miss)}</dd>
          </div>
          <div>
            <dt>Replayed after a scorecard</dt>
            <dd>{rate('control')}</dd>
          </div>
          <div>
            <dt>Replayed after a near miss</dt>
            <dd className="dm-variant">{rate('near_miss')}</dd>
          </div>
          <div>
            <dt>Chance the near miss wins</dt>
            <dd>{ctw}</dd>
          </div>
        </dl>
      ) : (
        <p className="dm-results-empty">Flagsmith didn’t answer. The lab shows the last result we have.</p>
      )}
      <p className="dm-results-note">Simulated players in the development environment.</p>
      <div className="dm-results-actions">
        <Link href="/lab?source=sim" className="btn-fork">
          Open the lab
        </Link>
        <button type="button" className="link dm-again" onClick={onAgain} data-testid="demo-run-again">
          Run again
        </button>
      </div>
    </section>
  );
}

export function DemoScreen() {
  const [step, setStep] = useState<Step>('player');
  const [calls, setCalls] = useState<DemoCall[]>([]);
  const [paused, setPaused] = useState(false);
  const [ended, setEnded] = useState<RunResult | null>(null);
  const [variant, setVariant] = useState<EndScreenVariant>('scorecard');
  const [results, setResults] = useState<LabResultsResponse | null | undefined>(undefined);
  const [pass, setPass] = useState(0);
  const [sheetOpen, setSheetOpen] = useState(false);
  const ctlRef = useRef<Control | null>(null);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const engine = initGameStore();
    engine.stop();
    sceneActions.setMode('play');
    sceneActions.setReplay(null);
    const ctl = createControl();
    ctlRef.current = ctl;

    const onCall = (c: DemoCall) => {
      if (!ctl.cancelled) setCalls((xs) => [...xs, c]);
    };
    const speed = Math.min(8, Math.max(0.5, getRemoteFlags().demoSpeed || 1));
    const botSeed = (Math.random() * 2 ** 32) >>> 0;

    (async () => {
      const s = createDemoSession(onCall);
      // New player
      await ctl.gate();
      await s.start();
      await hold(ctl, 600);
      // Run starts
      await ctl.gate();
      setStep('start');
      await s.runStarted();
      ctl.check();
      const r1 = await botRun(ctl, engine, 1, speed, botSeed);
      // Run ends
      ctl.check();
      setStep('end');
      await s.runFinished(r1.score);
      await ctl.gate();
      // End screen: the demo session's exposure decides what is shown
      setStep('screen');
      const v = await s.exposeEndScreen();
      ctl.check();
      setVariant(v);
      if (v === 'near_miss' && r1.nearMiss) sceneActions.setReplay(r1.nearMiss);
      sceneActions.setMode('endscreen');
      setEnded(r1);
      await hold(ctl, END_SCREEN_MS);
      // Plays again
      await ctl.gate();
      setStep('again');
      await s.replay();
      ctl.check();
      setEnded(null);
      await s.runStarted();
      ctl.check();
      const r2 = await botRun(ctl, engine, 2, speed * 3, botSeed ^ 0x9e3779b9);
      ctl.check();
      await s.runFinished(r2.score);
      // Results
      await ctl.gate();
      setStep('results');
      sceneActions.setReplay(null);
      sceneActions.setMode('endscreen');
      const res = await s.results();
      ctl.check();
      setResults(res);
    })().catch((e) => {
      if (!(e instanceof Cancelled)) throw e;
    });

    return () => {
      ctl.cancel();
      engine.stop();
      sceneActions.setReplay(null);
      sceneActions.setMode('story');
    };
  }, [pass]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [calls]);

  const onPause = useCallback(() => {
    const ctl = ctlRef.current;
    if (!ctl) return;
    ctl.setPaused(!ctl.paused);
    setPaused(ctl.paused);
  }, []);
  const onSkip = useCallback(() => {
    const ctl = ctlRef.current;
    if (!ctl) return;
    if (ctl.paused) {
      ctl.setPaused(false);
      setPaused(false);
    }
    ctl.skip();
  }, []);
  const onAgain = useCallback(() => {
    setStep('player');
    setCalls([]);
    setEnded(null);
    setResults(undefined);
    setPaused(false);
    setPass((p) => p + 1);
  }, []);

  const stepText = DEMO_STEPS.find((s) => s.id === step)!.text;
  const done = step === 'results' && results !== undefined;
  const caption = ended && variant === 'near_miss' ? ended.nearMiss?.caption ?? null : null;

  return (
    <main id="main" className="pl-play dm-play on-field" data-testid="demo" data-step={step} data-variant={variant}>
      <h1 className="sr-only">gatefall demo</h1>
      <StageOrPoster mode="play" className="pl-canvas" />

      <header className="dm-bar">
        <p className="dm-bar-name">Demo</p>
        <p className="dm-bar-step" aria-live="polite" data-testid="demo-step">
          {stepText}
        </p>
        <div className="dm-bar-actions">
          <button type="button" className="dm-btn" onClick={onPause} disabled={done} aria-pressed={paused} data-testid="demo-pause">
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button type="button" className="dm-btn" onClick={onSkip} disabled={step === 'results'} data-testid="demo-skip">
            Skip
          </button>
        </div>
        <p className="dm-bar-tag" data-testid="demo-tag">
          Development environment, simulated players{IS_DEMO_STUB ? ' (stub client)' : ''}
        </p>
      </header>

      {step !== 'results' ? <Hud /> : null}

      {ended && step === 'screen' ? (
        <div className="pl-end dm-end">
          <EndScreen result={ended} variant={variant} preview className="pl-endCard" />
          {caption ? (
            <p className="pl-caption" data-testid="variant-caption">
              {caption}
            </p>
          ) : null}
        </div>
      ) : null}

      {step === 'results' ? (
        <div className="dm-results-wrap">
          {results === undefined ? <p className="dm-results-loading">Asking Flagsmith for the results…</p> : <ResultsCard data={results} onAgain={onAgain} />}
        </div>
      ) : null}

      <aside className="dm-drawer" data-open={sheetOpen} aria-labelledby="dm-drawer-title" data-testid="demo-drawer">
        <h2 id="dm-drawer-title" className="dm-drawer-title">
          <button type="button" className="dm-drawer-toggle" onClick={() => setSheetOpen((o) => !o)} aria-expanded={sheetOpen}>
            Flagsmith calls, as they happen <span className="dm-drawer-n tnum">{calls.length}</span>
          </button>
        </h2>
        <ol ref={listRef} className="dm-calls" aria-live="polite">
          {calls.map((c) => (
            <CallRow key={c.id} c={c} />
          ))}
        </ol>
      </aside>
    </main>
  );
}
