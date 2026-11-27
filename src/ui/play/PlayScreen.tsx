'use client';

// /play end to end (03_AGENT_FRONTEND.md T3).
// idle → first Start: ensureIdentified → getEndScreen → trackRunStarted → countdown → running (45 s)
// → ended: trackRunFinished, recordExposure() once per session (before the treatment renders),
// near_miss arm only: sceneStore.replay (A's ReplayScene plays it). Play again: trackReplay() once → next run.
import { useCallback, useEffect, useRef, useState } from 'react';
import { bus } from '../../contracts/events';
import type { EndScreenVariant, GateId, RunResult } from '../../contracts/types';
import type { FlipSource } from '../../game/engine';
import { bindKeyboard, createFlipper } from '../../game/input';
import { startLoop } from '../../game/loop';
import { initGameStore, useGameStore } from '../../game/store';
import { sceneActions } from '../../state/sceneStore';
import { TRAIT_DEVICE, TRAIT_HANDLE } from '../../flagsmith/names';
import { DebugChip } from '../DebugChip';
import { EndScreen } from '../EndScreen';
import { IS_DEV_ENV } from '../env';
import {
  ensureIdentified,
  getEndScreen,
  recordExposure,
  trackReplay,
  trackRunFinished,
  trackRunStarted,
} from '../flagsmith';
import { Toast } from '../Toast';
import { GateButton } from './GateButton';
import { Hud } from './Hud';
import { StageOrPoster } from '../../scene/StageOrPoster';
import './play.css';

export const IDENTIFY_FAILED_COPY = "Couldn't reach the experiment. You can still play; this run won't count.";
const RUNS_KEY = 'gf.runs';
const HANDLE_KEY = 'gf.handle';

/** Exposure is recorded once per page session, at the first end screen. */
let exposureRecorded = false;

function nextRunIndex(): number {
  try {
    const n = (Number(localStorage.getItem(RUNS_KEY)) || 0) + 1;
    localStorage.setItem(RUNS_KEY, String(n));
    return n;
  } catch {
    return 1;
  }
}

function traits(): Record<string, string> {
  const t: Record<string, string> = {
    [TRAIT_DEVICE]: window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
  };
  try {
    const handle = localStorage.getItem(HANDLE_KEY);
    if (handle) t[TRAIT_HANDLE] = handle.slice(0, 16);
  } catch {
    /* storage blocked */
  }
  return t;
}

export function PlayScreen() {
  const engine = useGameStore((s) => s.engine);
  const phase = useGameStore((s) => s.phase);
  const countdown = useGameStore((s) => s.countdown);
  const gates = useGameStore((s) => s.gates);
  const paused = useGameStore((s) => s.paused);

  const [variant, setVariant] = useState<EndScreenVariant>('scorecard');
  const [ended, setEnded] = useState<RunResult | null>(null);
  const [starting, setStarting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');

  const identified = useRef<'none' | 'ok' | 'failed'>('none');
  const variantRef = useRef<EndScreenVariant>('scorecard');
  const runIndex = useRef(0);
  const playAgainLock = useRef(false);
  const flipRef = useRef<((gate: GateId, source: FlipSource) => unknown) | null>(null);
  const startBtn = useRef<HTMLButtonElement>(null);

  // engine, loop, keyboard
  useEffect(() => {
    const e = initGameStore();
    e.stop();
    sceneActions.setMode('play');
    sceneActions.setReplay(null);
    let speed = 1;
    if (IS_DEV_ENV) speed = Number(new URLSearchParams(location.search).get('speed')) || 1;
    const stopLoop = startLoop(e, { speed });
    const flip = createFlipper(e);
    flipRef.current = flip;
    const unbind = bindKeyboard(flip);

    const offEnd = e.onEnd((r) => {
      trackRunFinished(r.score);
      if (!exposureRecorded && identified.current === 'ok') {
        exposureRecorded = true;
        recordExposure();
      }
      const v = variantRef.current;
      if (v === 'near_miss' && r.nearMiss) {
        // A's ReplayScene asks the engine for the replay (0.35×, twice, then hold)
        sceneActions.setReplay(r.nearMiss);
      } else sceneActions.setReplay(null);
      sceneActions.setMode('endscreen');
      playAgainLock.current = false;
      setEnded(r);
      setAnnounce(`Run over. Score ${r.score}. Play again?`);
    });

    // pause on tab hide during a run (no timer cheat); resume with 3·2·1
    const onVis = () => {
      if (document.visibilityState === 'hidden') e.pause();
      else e.resume();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      stopLoop();
      unbind();
      offEnd();
      document.removeEventListener('visibilitychange', onVis);
      e.stop();
      flipRef.current = null;
      sceneActions.setReplay(null);
      sceneActions.setMode('story');
    };
  }, []);

  useEffect(() => {
    if (phase === 'idle') startBtn.current?.focus({ preventScroll: true });
  }, [phase, engine]);

  const beginRun = useCallback(() => {
    if (!engine) return;
    const i = nextRunIndex();
    runIndex.current = i;
    trackRunStarted(i);
    bus.emit('run:start', { runIndex: i });
    sceneActions.setReplay(null);
    sceneActions.setMode('play');
    setEnded(null);
    setAnnounce('');
    engine.start({ runIndex: i });
  }, [engine]);

  const onStart = useCallback(async () => {
    if (starting || !engine) return;
    setStarting(true);
    if (identified.current === 'none') {
      try {
        await ensureIdentified(traits());
        identified.current = 'ok';
      } catch {
        identified.current = 'failed';
        setToast(IDENTIFY_FAILED_COPY);
      }
      variantRef.current = identified.current === 'ok' ? getEndScreen() : 'scorecard';
      setVariant(variantRef.current);
    }
    setStarting(false);
    beginRun();
  }, [starting, engine, beginRun]);

  const onPlayAgain = useCallback(() => {
    if (playAgainLock.current) return;
    playAgainLock.current = true;
    trackReplay();
    bus.emit('endscreen:replay-click', { runIndex: runIndex.current });
    beginRun();
  }, [beginRun]);

  const onFlip = useCallback((gate: GateId, source: FlipSource) => {
    flipRef.current?.(gate, source);
  }, []);

  const clearToast = useCallback(() => setToast(null), []);

  const showEnd = phase === 'ended' && ended;
  const caption = showEnd && variant === 'near_miss' ? ended.nearMiss?.caption ?? null : null;

  return (
    <main id="main" className={`pl-play on-field`} data-phase={phase} data-variant={variant}>
      <h1 className="sr-only">Play gatefall</h1>
      {engine ? (
        <StageOrPoster mode="play" className="pl-canvas" />
      ) : null}
      <Hud />

      {phase === 'idle' ? (
        <div className="pl-intro">
          <section className={`pl-introCard on-ground`} aria-labelledby="intro-text">
            <p id="intro-text" className="pl-introText">
              Sort each marble into its colour. Flip gate A with F or ←, gate B with J or →. 45 seconds.
            </p>
            <button
              ref={startBtn}
              type="button"
              className="btn-fork"
              data-testid="start"
              onClick={onStart}
              disabled={!engine}
              aria-busy={starting}
            >
              {starting ? 'Starting…' : 'Start'}
            </button>
          </section>
        </div>
      ) : null}

      {phase === 'countdown' && countdown > 0 ? (
        <div className="pl-countdown" aria-hidden="true">
          <span key={`${countdown}-${paused}`} className="pl-countNum">
            {countdown}
          </span>
        </div>
      ) : null}

      {phase !== 'ended' && phase !== 'idle' ? (
        <div className="pl-gates">
          <GateButton gate="A" state={gates.A} onFlip={onFlip} />
          <GateButton gate="B" state={gates.B} onFlip={onFlip} />
        </div>
      ) : null}

      {showEnd ? (
        <div className="pl-end">
          <EndScreen result={ended} variant={variant} onPlayAgain={onPlayAgain} className="pl-endCard" />
          {caption ? (
            <p className="pl-caption" data-testid="variant-caption">
              {caption}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <Toast message={toast} onDone={clearToast} />
      <DebugChip />
    </main>
  );
}
