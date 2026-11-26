// useGameStore: the engine instance plus the few values React renders.
// The snapshot is a stable reference that the scene and the HUD read per frame; React state
// changes only on phase changes, gate flips, the countdown step and the run result.
import { create } from 'zustand';
import { bus } from '../contracts/events';
import type { GamePhase, GateId, GateState, RunResult } from '../contracts/types';
import { COUNTDOWN_STEP_S, createEngine, type Engine } from './engine';
import { onFrame } from './loop';

export interface GameStoreState {
  engine: Engine;
  phase: GamePhase;
  paused: boolean;
  /** 3, 2, 1 during the countdown, 0 otherwise */
  countdown: number;
  gates: Record<GateId, GateState>;
  result: RunResult | null;
}

let engine: Engine | null = null;

function makeEngine(): Engine {
  const seed = (Math.random() * 2 ** 32) >>> 0;
  return createEngine(seed);
}

/** The page's one engine. Created lazily in the browser. */
export function getEngine(): Engine {
  if (engine) return engine;
  const e = makeEngine();
  engine = e;
  e.onPhase((phase) => {
    useGameStore.setState({
      phase,
      paused: e.paused,
      countdown: phase === 'countdown' ? Math.ceil(e.countdownLeft / COUNTDOWN_STEP_S) : 0,
    });
  });
  e.onFlip(({ gate, to, t, source }) => {
    useGameStore.setState((s) => ({ gates: { ...s.gates, [gate]: to } }));
    bus.emit('gate:flip', { gate, to, t, source });
  });
  e.onBinned((ev) => bus.emit('marble:binned', ev));
  e.onEnd((r) => {
    useGameStore.setState({ result: r });
    bus.emit('run:end', r);
  });
  onFrame((eng) => {
    const s = useGameStore.getState();
    const cd = eng.phase === 'countdown' ? Math.ceil(eng.countdownLeft / COUNTDOWN_STEP_S) : 0;
    if (cd !== s.countdown || eng.paused !== s.paused) useGameStore.setState({ countdown: cd, paused: eng.paused });
    const g = eng.snapshot.gates;
    if (g.A !== s.gates.A || g.B !== s.gates.B) useGameStore.setState({ gates: { A: g.A, B: g.B } });
  });
  return e;
}

export const useGameStore = create<GameStoreState>()(() => ({
  // replaced on first getEngine(); a placeholder keeps the type non-null for SSR
  engine: null as unknown as Engine,
  phase: 'idle',
  paused: false,
  countdown: 0,
  gates: { A: 'left', B: 'left' },
  result: null,
}));

/** Call once on the client before reading engine from the store. */
export function initGameStore(): Engine {
  const e = getEngine();
  if (useGameStore.getState().engine !== e) useGameStore.setState({ engine: e, phase: e.phase });
  return e;
}
