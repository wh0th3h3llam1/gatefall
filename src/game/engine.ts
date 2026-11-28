// GATEFALL game engine: a pure, deterministic TS simulation (03_AGENT_FRONTEND.md T1).
// No React, no DOM. `tick(dt)` is driven by requestAnimationFrame (src/game/loop.ts).
// A fixed 1/120 s timestep with an accumulator; time is stepIndex * STEP, so a run re-simulated
// from (seed, flips) lands on exactly the same numbers. The snapshot is written in place.
import {
  BIN_INDEX,
  MAX_MARBLES,
  RUN_SECONDS,
  type BinId,
  type GameSnapshot,
  type GamePhase,
  type GateFlip,
  type GateId,
  type GateState,
  type MarbleRec,
  type NearMiss,
  type RunResult,
} from '../contracts/types';
import { TRACK_PATHS as PATHS, pointAt, type TrackId as SegmentId } from './layout';
import { computeNearMiss } from './nearMiss';
import { mixSeed, mulberry32 } from './prng';
import { WRONG_FLASH_S, neededState, pointsFor, routedBin } from './scoring';

export const STEP = 1 / 120;
export const COUNTDOWN_STEP_S = 0.45;
export const COUNTDOWN_S = COUNTDOWN_STEP_S * 3;
export const BASE_SPEED = 1.1; // m/s along the track (layout tracks total ~4 m to the far bin)
export const GATE_ANIM_S = 0.09;
const MAX_STEPS_PER_TICK = 2400;
const BINS: readonly BinId[] = ['yellow', 'white', 'red'];

export type FlipSource = 'key' | 'pointer' | 'auto';
export type EngineView = 'idle' | 'live' | 'attract' | 'replay';
type SimKind = 'run' | 'attract';

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);

/** Spawn interval eases from 1.10 s to 0.42 s over the run. */
export function spawnInterval(t: number): number {
  return lerp(1.1, 0.42, smooth(Math.min(1, Math.max(0, t / RUN_SECONDS))));
}
/** Marble speed multiplier rises 1.0 → 1.35× over the run. */
export function speedMul(t: number): number {
  return lerp(1, 1.35, Math.min(1, Math.max(0, t / RUN_SECONDS)));
}

interface LiveMarble {
  rec: MarbleRec;
  seg: SegmentId;
  s: number;
  v: number;
  // attract auto-player plan
  leadA: number;
  leadB: number;
  okA: boolean;
  okB: boolean;
  doneA: boolean;
  doneB: boolean;
}

/** The demo bot (/play?demo=1): plays a live run with good but imperfect timing.
 *  Its choices use their own PRNG, so the run's marbles match resimulate(log) exactly. */
export interface BotOptions {
  seed: number;
  /** chance that a needed flip comes late, just after the marble crossed (default 0.14) */
  lateRate?: number;
}

interface BotState {
  rand: () => number;
  lateRate: number;
  lates: number;
  pending: { gate: GateId; to: GateState; at: number }[];
}

/** No late flip by this time: the next marble that needs one gets it late. */
const BOT_FORCE_LATE_T = 16;

interface SimHooks {
  onBinned?: (id: number, bin: BinId, correct: boolean) => void;
  onAutoFlip?: (gate: GateId, to: GateState, t: number) => void;
}

/** One simulated machine: a run, the attract loop or a replay. */
class Sim {
  readonly kind: SimKind;
  readonly rand: () => number;
  stepN = 0;
  t = 0;
  gates: Record<GateId, GateState> = { A: 'left', B: 'left' };
  gateAnim: Record<GateId, number> = { A: 0, B: 0 };
  active: LiveMarble[] = [];
  records: MarbleRec[] = [];
  flips: GateFlip[] = [];
  flash: Partial<Record<BinId, number>> = {};
  nextSpawn = 0.35;
  extraSpawnAt = -1;
  nextId = 1;
  score = 0;
  streak = 0;
  bestStreak = 0;
  correct = 0;
  lost = 0;
  /** after the run ends: marbles roll on into bins, nothing is scored or recorded */
  draining = false;
  hooks: SimHooks;
  bot: BotState | null = null;

  constructor(seed: number, kind: SimKind, hooks: SimHooks = {}, bot?: BotOptions) {
    this.rand = mulberry32(seed);
    this.kind = kind;
    this.hooks = hooks;
    if (bot) this.bot = { rand: mulberry32(bot.seed >>> 0), lateRate: bot.lateRate ?? 0.14, lates: 0, pending: [] };
  }

  private autoFlip(gate: GateId, to: GateState): void {
    if (this.gates[gate] === to) return;
    this.flip(gate, to);
    this.hooks.onAutoFlip?.(gate, to, this.t);
  }

  /** Attract mode keeps its 82% plan; the bot sets a gate the wrong way only 4% of the time. */
  private botOk(planned: boolean): boolean {
    return this.bot ? this.bot.rand() >= 0.04 : planned;
  }

  /** The bot: a needed flip that comes late, landing 60–360 ms after the marble crosses. */
  private botLate(gate: GateId, need: GateState, tta: number): boolean {
    const b = this.bot;
    if (!b || this.gates[gate] === need) return false;
    const forced = b.lates === 0 && this.t >= BOT_FORCE_LATE_T;
    if (!forced && b.rand() >= b.lateRate) return false;
    b.lates++;
    b.pending.push({ gate, to: need, at: this.t + tta + 0.06 + b.rand() * 0.3 });
    return true;
  }

  flip(gate: GateId, to: GateState): void {
    if (this.gates[gate] === to) return;
    this.gates[gate] = to;
    if (!this.draining) this.flips.push({ gate, t: this.t, to });
  }

  private spawn(): void {
    if (this.active.length >= MAX_MARBLES) return;
    const r = this.rand();
    const routed = routedBin(this.gates.A, this.gates.B);
    let color: BinId;
    if (r < 0.4) color = routed;
    else {
      const others = BINS.filter((b) => b !== routed);
      color = others[this.rand() < 0.5 ? 0 : 1];
    }
    const p = this.kind === 'attract' ? 0.3 : this.t / RUN_SECONDS;
    const rec: MarbleRec = { id: this.nextId++, color, spawnT: this.t };
    this.records.push(rec);
    this.active.push({
      rec,
      seg: 'chute',
      s: 0,
      v: BASE_SPEED * (this.kind === 'attract' ? speedMul(0.3 * RUN_SECONDS) : lerp(1, 1.35, Math.min(1, p))),
      leadA: lerp(0.18, 0.32, this.rand()),
      leadB: lerp(0.18, 0.32, this.rand()),
      okA: this.rand() < 0.82,
      okB: this.rand() < 0.82,
      doneA: false,
      doneB: false,
    });
  }

  private spawning(): boolean {
    if (this.kind === 'attract') return true;
    return !this.draining && this.t < RUN_SECONDS;
  }

  private autoPlay(m: LiveMarble): void {
    if (m.seg === 'chute' && !m.doneA) {
      const tta = (PATHS.chute.length - m.s) / m.v;
      if (tta <= m.leadA) {
        m.doneA = true;
        const need = neededState(m.rec.color, 'A')!;
        if (this.botLate('A', need, tta)) return;
        this.autoFlip('A', this.botOk(m.okA) ? need : need === 'left' ? 'right' : 'left');
      }
    } else if (m.seg === 'A_right' && !m.doneB) {
      const ttb = (PATHS.A_right.length - m.s) / m.v;
      const need = neededState(m.rec.color, 'B');
      if (ttb <= m.leadB && need) {
        m.doneB = true;
        if (this.botLate('B', need, ttb)) return;
        this.autoFlip('B', this.botOk(m.okB) ? need : need === 'left' ? 'right' : 'left');
      }
    }
  }

  /** Advances exactly one STEP. */
  step(): void {
    const t = this.t;
    // The bot flips first, as a player's flips land between steps: a re-simulation applies the
    // logged flips before the step, and the spawn colour depends on the gates.
    if (this.bot && !this.draining) {
      const b = this.bot;
      if (b.pending.some((p) => p.at <= t)) {
        const due = b.pending.filter((p) => p.at <= t);
        b.pending = b.pending.filter((p) => p.at > t);
        for (const p of due) this.autoFlip(p.gate, p.to);
      }
      for (const m of this.active) this.autoPlay(m);
    }
    if (this.spawning()) {
      if (t >= this.nextSpawn) {
        this.spawn();
        if (this.kind === 'attract') this.nextSpawn = t + 0.9 + this.rand() * 0.3;
        else {
          this.nextSpawn = t + spawnInterval(t);
          if (t >= 30 && this.rand() < 0.15) this.extraSpawnAt = t + 0.2;
        }
      }
      if (this.extraSpawnAt >= 0 && t >= this.extraSpawnAt) {
        this.extraSpawnAt = -1;
        this.spawn();
      }
    }

    if (this.kind === 'attract') for (const m of this.active) this.autoPlay(m);

    for (let i = 0; i < this.active.length; i++) {
      const m = this.active[i];
      let dist = m.v * STEP;
      let tt = t;
      for (;;) {
        const len = PATHS[m.seg].length;
        const remain = len - m.s;
        if (dist < remain) {
          m.s += dist;
          break;
        }
        tt += remain / m.v;
        dist -= remain;
        m.s = 0;
        if (this.node(m, tt)) {
          this.active.splice(i, 1);
          i--;
          break;
        }
      }
    }

    for (const b of BINS) {
      const f = this.flash[b];
      if (f !== undefined) this.flash[b] = f - STEP > 0 ? f - STEP : 0;
    }
    this.animateGates(STEP);

    this.stepN++;
    this.t = this.stepN * STEP;
  }

  /** Moves the gate blades toward their states (also used while the countdown holds time). */
  animateGates(dt: number): void {
    for (const g of ['A', 'B'] as const) {
      const target = this.gates[g] === 'right' ? 1 : 0;
      const cur = this.gateAnim[g];
      const d = dt / GATE_ANIM_S;
      this.gateAnim[g] = cur < target ? Math.min(target, cur + d) : Math.max(target, cur - d);
    }
  }

  /** Handles reaching the end of a segment at time tt. Returns true when the marble left the track. */
  private node(m: LiveMarble, tt: number): boolean {
    const rec = m.rec;
    const record = !this.draining;
    switch (m.seg) {
      case 'chute': {
        const state = this.gates.A;
        if (record) rec.crossedA = { t: tt, state };
        m.seg = state === 'left' ? 'A_left' : 'A_right';
        return false;
      }
      case 'A_right': {
        const state = this.gates.B;
        if (record) rec.crossedB = { t: tt, state };
        m.seg = state === 'left' ? 'B_left' : 'B_right';
        return false;
      }
      default: {
        const bin: BinId = m.seg === 'A_left' ? 'yellow' : m.seg === 'B_left' ? 'white' : 'red';
        const correct = bin === rec.color;
        if (record) {
          rec.bin = bin;
          rec.binT = tt;
          rec.correct = correct;
          if (this.kind === 'run') {
            if (correct) {
              this.streak++;
              this.correct++;
              this.score += pointsFor(this.streak);
              if (this.streak > this.bestStreak) this.bestStreak = this.streak;
            } else {
              this.streak = 0;
              this.lost++;
            }
          }
        }
        if (!correct) this.flash[bin] = WRONG_FLASH_S;
        this.hooks.onBinned?.(rec.id, bin, correct);
        return true;
      }
    }
  }

  write(snap: GameSnapshot, onlyId: number | null): void {
    let n = 0;
    for (const m of this.active) {
      if (onlyId !== null && m.rec.id !== onlyId) continue;
      pointAt(PATHS[m.seg], m.s, snap.pos, n * 3);
      snap.color[n] = BIN_INDEX[m.rec.color];
      n++;
    }
    snap.count = n;
    snap.t = this.t;
    snap.gates.A = this.gates.A;
    snap.gates.B = this.gates.B;
    snap.gateAnim.A = this.gateAnim.A;
    snap.gateAnim.B = this.gateAnim.B;
    for (const b of BINS) {
      const f = this.flash[b];
      if (f) snap.flash[b] = f;
      else delete snap.flash[b];
    }
    snap.score = this.kind === 'run' ? this.score : 0;
    snap.streak = this.kind === 'run' ? this.streak : 0;
    snap.timeLeft = this.kind === 'run' ? Math.max(0, RUN_SECONDS - this.t) : RUN_SECONDS;
  }
}

export interface RunLog {
  seed: number;
  runIndex: number;
  marbles: MarbleRec[];
  flips: GateFlip[];
}

export interface ReplayOptions {
  /** show only this marble (plus the gates); default: the trace's near-miss marble if given */
  marbleId?: number | null;
  /** how many times the window plays before holding the last frame (default 2) */
  loops?: number;
}

export interface Engine {
  readonly snapshot: GameSnapshot;
  readonly phase: GamePhase;
  readonly view: EngineView;
  readonly paused: boolean;
  /** seconds left in the 3·2·1 countdown (0 outside it) */
  readonly countdownLeft: number;
  readonly result: RunResult | null;
  readonly log: RunLog | null;
  /** 0..1 progress through the current replay window, and how many loops finished */
  readonly replayState: { progress: number; loop: number; holding: boolean } | null;
  /** `bot`: the demo bot plays this run (its flips are logged like a player's) */
  start(opts?: { runIndex?: number; bot?: BotOptions }): void;
  stop(): void;
  pause(): void;
  resume(): void;
  tick(dt: number): void;
  flip(gate: GateId, source?: FlipSource): GateState | null;
  onEnd(cb: (r: RunResult) => void): () => void;
  onPhase(cb: (p: GamePhase) => void): () => void;
  onFlip(cb: (e: { gate: GateId; to: GateState; t: number; source: FlipSource }) => void): () => void;
  onBinned(cb: (e: { id: number; bin: BinId; correct: boolean }) => void): () => void;
  startAttract(): void;
  replay(trace: NearMiss['trace'] | NearMiss, speed?: number, opts?: ReplayOptions): void;
}

/** Re-simulates a whole run from its log (seed + flips). Used by tests to prove determinism. */
export function resimulate(log: RunLog): MarbleRec[] {
  const sim = new Sim(log.seed, 'run');
  let i = 0;
  while (sim.t < RUN_SECONDS - 1e-9) {
    while (i < log.flips.length && log.flips[i].t <= sim.t + 1e-9) {
      const f = log.flips[i++];
      sim.flip(f.gate, f.to);
    }
    sim.step();
  }
  return copyRecs(sim.records);
}

export function createSnapshot(): GameSnapshot {
  return {
    t: 0,
    phase: 'idle',
    gates: { A: 'left', B: 'left' },
    gateAnim: { A: 0, B: 0 },
    count: 0,
    pos: new Float32Array(MAX_MARBLES * 3),
    color: new Uint8Array(MAX_MARBLES),
    flash: {},
    score: 0,
    streak: 0,
    timeLeft: RUN_SECONDS,
  };
}

function copyRecs(recs: MarbleRec[]): MarbleRec[] {
  return recs.map((r) => ({
    ...r,
    crossedA: r.crossedA && { ...r.crossedA },
    crossedB: r.crossedB && { ...r.crossedB },
  }));
}

export function createEngine(seed: number): Engine {
  const snapshot = createSnapshot();
  let phase: GamePhase = 'idle';
  let view: EngineView = 'idle';
  let paused = false;
  let countdownLeft = 0;
  let acc = 0;
  let live: Sim | null = null;
  let attract: Sim | null = null;
  let result: RunResult | null = null;
  let log: RunLog | null = null;
  let runIndex = 1;
  const idleGates: Record<GateId, GateState> = { A: 'left', B: 'left' };

  // replay state
  let rp: {
    sim: Sim;
    fromT: number;
    toT: number;
    speed: number;
    onlyId: number | null;
    loops: number;
    loop: number;
    holding: boolean;
    flipIdx: number;
  } | null = null;

  const endCbs = new Set<(r: RunResult) => void>();
  const phaseCbs = new Set<(p: GamePhase) => void>();
  const flipCbs = new Set<(e: { gate: GateId; to: GateState; t: number; source: FlipSource }) => void>();
  const binCbs = new Set<(e: { id: number; bin: BinId; correct: boolean }) => void>();

  const hooks: SimHooks = {
    onBinned: (id, bin, correct) => binCbs.forEach((f) => f({ id, bin, correct })),
    onAutoFlip: (gate, to, t) => flipCbs.forEach((f) => f({ gate, to, t, source: 'auto' })),
  };

  function setPhase(p: GamePhase) {
    if (phase === p) return;
    phase = p;
    snapshot.phase = p;
    phaseCbs.forEach((f) => f(p));
  }

  function writeIdle() {
    snapshot.count = 0;
    snapshot.gates.A = idleGates.A;
    snapshot.gates.B = idleGates.B;
    snapshot.gateAnim.A = idleGates.A === 'right' ? 1 : 0;
    snapshot.gateAnim.B = idleGates.B === 'right' ? 1 : 0;
    snapshot.score = 0;
    snapshot.streak = 0;
    snapshot.timeLeft = RUN_SECONDS;
    snapshot.t = 0;
    for (const b of BINS) delete snapshot.flash[b];
  }

  function finishRun(sim: Sim) {
    sim.draining = true;
    log = { seed: mixSeed(seed, runIndex), runIndex, marbles: copyRecs(sim.records), flips: sim.flips.slice() };
    result = {
      runIndex,
      score: sim.score,
      correct: sim.correct,
      lost: sim.lost,
      bestStreak: sim.bestStreak,
      durationS: RUN_SECONDS,
      nearMiss: computeNearMiss(log.marbles, log.flips),
    };
    setPhase('ended');
    const r = result;
    endCbs.forEach((f) => f(r));
  }

  function newReplaySim(): Sim {
    return new Sim(log!.seed, 'run');
  }

  function replayStep(): void {
    if (!rp || !log) return;
    const sim = rp.sim;
    // apply recorded flips that happened at or before this step's time
    while (rp.flipIdx < log.flips.length && log.flips[rp.flipIdx].t <= sim.t + 1e-9) {
      const f = log.flips[rp.flipIdx++];
      sim.flip(f.gate, f.to);
    }
    sim.step();
  }

  function seekReplay(): void {
    if (!rp) return;
    rp.sim = newReplaySim();
    rp.flipIdx = 0;
    while (rp.sim.t < rp.fromT) replayStep();
  }

  const engine: Engine = {
    snapshot,
    get phase() {
      return phase;
    },
    get view() {
      return view;
    },
    get paused() {
      return paused;
    },
    get countdownLeft() {
      return phase === 'countdown' ? Math.max(0, countdownLeft) : 0;
    },
    get result() {
      return result;
    },
    get log() {
      return log;
    },
    get replayState() {
      if (!rp) return null;
      const span = rp.toT - rp.fromT;
      return { progress: span > 0 ? Math.min(1, (rp.sim.t - rp.fromT) / span) : 1, loop: rp.loop, holding: rp.holding };
    },

    start(opts) {
      runIndex = opts?.runIndex ?? runIndex;
      live = new Sim(mixSeed(seed, runIndex), 'run', hooks, opts?.bot);
      result = null;
      rp = null;
      attract = null;
      view = 'live';
      paused = false;
      acc = 0;
      countdownLeft = COUNTDOWN_S;
      live.write(snapshot, null);
      setPhase('countdown');
    },

    stop() {
      live = null;
      attract = null;
      rp = null;
      view = 'idle';
      paused = false;
      writeIdle();
      setPhase('idle');
    },

    pause() {
      if (phase === 'running' || phase === 'countdown') paused = true;
    },

    resume() {
      if (!paused) return;
      paused = false;
      acc = 0;
      if (phase === 'running' || phase === 'countdown') {
        countdownLeft = COUNTDOWN_S;
        phase = 'running'; // force the phase callback to fire for the resume countdown
        setPhase('countdown');
      }
    },

    tick(dtIn) {
      if (paused) return;
      let dt = dtIn;
      if (!(dt > 0)) return;

      if (phase === 'countdown') {
        countdownLeft -= dt;
        if (live) {
          live.animateGates(Math.min(dt, countdownLeft > 0 ? dt : dt + countdownLeft));
          live.write(snapshot, null);
        }
        if (countdownLeft > 0) return;
        dt = -countdownLeft; // carry the overshoot into the run
        countdownLeft = 0;
        setPhase('running');
      }

      if (view === 'replay' && rp) {
        if (rp.holding) return;
        acc += dt * rp.speed;
        let n = 0;
        while (acc >= STEP && n++ < MAX_STEPS_PER_TICK) {
          acc -= STEP;
          replayStep();
          if (rp.sim.t >= rp.toT) {
            rp.loop++;
            if (rp.loop >= rp.loops) {
              rp.holding = true;
              break;
            }
            seekReplay();
          }
        }
        rp.sim.write(snapshot, rp.onlyId);
        return;
      }

      const sim = view === 'live' ? live : view === 'attract' ? attract : null;
      if (!sim) return;
      acc += dt;
      let n = 0;
      while (acc >= STEP && n++ < MAX_STEPS_PER_TICK) {
        acc -= STEP;
        sim.step();
        if (sim === live && phase === 'running' && sim.t >= RUN_SECONDS - 1e-9) {
          sim.write(snapshot, null);
          finishRun(sim);
          // an onEnd listener may have switched the view (replay); don't overwrite its snapshot
          if (view !== 'live') return;
        }
      }
      if (n > MAX_STEPS_PER_TICK) acc = 0;
      sim.write(snapshot, null);
    },

    flip(gate, source = 'key') {
      if (view === 'replay' || view === 'attract') return null;
      if (phase === 'ended') return null;
      if (view === 'idle' || !live) {
        idleGates[gate] = idleGates[gate] === 'left' ? 'right' : 'left';
        writeIdle();
        flipCbs.forEach((f) => f({ gate, to: idleGates[gate], t: 0, source }));
        return idleGates[gate];
      }
      if (paused) return null;
      const to: GateState = live.gates[gate] === 'left' ? 'right' : 'left';
      live.flip(gate, to);
      snapshot.gates[gate] = to;
      const t = live.t;
      flipCbs.forEach((f) => f({ gate, to, t, source }));
      return to;
    },

    onEnd(cb) {
      endCbs.add(cb);
      return () => endCbs.delete(cb);
    },
    onPhase(cb) {
      phaseCbs.add(cb);
      return () => phaseCbs.delete(cb);
    },
    onFlip(cb) {
      flipCbs.add(cb);
      return () => flipCbs.delete(cb);
    },
    onBinned(cb) {
      binCbs.add(cb);
      return () => binCbs.delete(cb);
    },

    startAttract() {
      // idempotent: the scene calls this on every scene-store change while attract is on
      if (view === 'attract' && attract) return;
      live = null;
      rp = null;
      result = null;
      attract = new Sim(mixSeed(seed, 0xa77ac7), 'attract', hooks);
      view = 'attract';
      paused = false;
      acc = 0;
      attract.write(snapshot, null);
      setPhase('idle');
    },

    replay(traceOrNearMiss, speed = 0.35, opts = {}) {
      if (!log) return;
      const isNm = 'marbleId' in traceOrNearMiss;
      const trace = isNm ? traceOrNearMiss.trace : traceOrNearMiss;
      const onlyId = opts.marbleId !== undefined ? opts.marbleId : isNm ? traceOrNearMiss.marbleId : null;
      rp = {
        sim: newReplaySim(),
        fromT: trace.fromT,
        toT: trace.toT,
        speed,
        onlyId,
        loops: Math.max(1, opts.loops ?? 2),
        loop: 0,
        holding: false,
        flipIdx: 0,
      };
      seekReplay();
      view = 'replay';
      acc = 0;
      rp.sim.write(snapshot, onlyId);
    },
  };

  return engine;
}
