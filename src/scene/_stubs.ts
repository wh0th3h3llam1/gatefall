// TEMPORARY stubs for Agent B's modules. Owner: Agent A. DELETE AT MERGE.
// Shapes follow 01_SHARED_CONTRACTS.md v1.2. src/scene/deps.ts is the only importer: at merge the Lead
// points deps.ts at src/game/layout.ts, src/game/store.ts, src/game/input.ts and src/state/sceneStore.ts.
//
// The stub engine below is NOT B's engine. It is a small simulation so the scene can be built and
// verified (marbles on tracks, gates, bins, flashes, attract, replay). Labelled as simulated in the
// harness UI and in PROGRESS.md.
import { create } from 'zustand';
import { CatmullRomCurve3, Vector3 } from 'three';
import {
  BIN_INDEX,
  MAX_MARBLES,
  type BinId,
  type GameSnapshot,
  type GateId,
  type GateState,
  type NearMiss,
  type SceneState,
} from '@/contracts/types';

// ---------------------------------------------------------------------------------------------------
// layout.ts stub — the geometry numbers (metres). Tracks are marble-CENTRE polylines.
// ---------------------------------------------------------------------------------------------------
export type Vec3 = [number, number, number];
export type TrackId = 'chute' | 'A_left' | 'A_right' | 'B_left' | 'B_right';

const X0 = -0.15; // centre the machine on x = 0
const v = (x: number, y: number, z = 0): Vec3 => [x + X0, y, z];

export const MARBLE_R = 0.09;
export const DISC = { r: 4.2, y: 0 } as const;

export const GATE_POS: Record<GateId, Vec3> = {
  A: v(0, 2.35, 0),
  B: v(1.05, 1.3, 0),
};

/** Bin mouth centre (top of the bin opening). */
export const BIN_POS: Record<BinId, Vec3> = {
  yellow: v(-1.65, 0.56, 0),
  white: v(0.25, 0.56, 0),
  red: v(1.95, 0.56, 0),
};
export const BIN_SIZE: Vec3 = [0.72, 0.5, 0.56]; // w, h, d

export const HOPPER = { pos: v(-0.9, 3.32, 0), exit: v(-0.9, 2.98, 0), r: 0.46 } as const;

export const TRACKS: Record<TrackId, Vec3[]> = {
  chute: [v(-0.9, 2.98, 0), v(-0.62, 2.9, 0.06), v(-0.28, 2.8, 0.06), v(-0.05, 2.7, 0), v(0, 2.56, 0), GATE_POS.A],
  A_left: [
    GATE_POS.A,
    v(-0.32, 2.12, 0.06),
    v(-0.85, 1.62, 0.16),
    v(-1.38, 1.06, 0.1),
    v(-1.62, 0.78, 0),
    BIN_POS.yellow,
  ],
  A_right: [GATE_POS.A, v(0.32, 2.14, 0.04), v(0.74, 1.86, 0.06), v(1.0, 1.64, 0), v(1.05, 1.48, 0), GATE_POS.B],
  B_left: [GATE_POS.B, v(0.8, 1.1, 0.08), v(0.46, 0.86, 0.12), v(0.3, 0.72, 0), BIN_POS.white],
  B_right: [GATE_POS.B, v(1.32, 1.1, 0.08), v(1.72, 0.86, 0.12), v(1.9, 0.72, 0), BIN_POS.red],
};

// ---------------------------------------------------------------------------------------------------
// sceneStore stub — exact contract shape (§4). B writes everything except A's three fields.
// ---------------------------------------------------------------------------------------------------
export const useSceneStore = create<SceneState>(() => ({
  mode: 'story',
  station: 'hopper',
  storyProgress: 0,
  attract: true,
  lab: null,
  ship: 'idle',
  quality: 'high',
  reducedMotion: false,
  replay: null,
  leverProgress: 0,
}));

// ---------------------------------------------------------------------------------------------------
// Stub engine (simulated). Fixed 1/120 s step, arc-length motion along the shared track curves.
// ---------------------------------------------------------------------------------------------------
type Phase = 'hopper' | 'track' | 'fall' | 'rest';
interface M {
  id: number;
  color: BinId;
  phase: Phase;
  track: TrackId;
  s: number; // arc length on the current track
  speed: number;
  pos: Vector3;
  vel: Vector3;
  restT: number;
  rest: Vector3;
  planned: Partial<Record<GateId, boolean>>; // attract: decision made for this gate
  bin?: BinId;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NEEDED: Record<BinId, { A: GateState; B?: GateState }> = {
  yellow: { A: 'left' },
  white: { A: 'right', B: 'left' },
  red: { A: 'right', B: 'right' },
};

let curves: Record<TrackId, CatmullRomCurve3> | null = null;
function getCurves() {
  if (curves) return curves;
  curves = {} as Record<TrackId, CatmullRomCurve3>;
  for (const id of Object.keys(TRACKS) as TrackId[]) {
    const c = new CatmullRomCurve3(
      TRACKS[id].map((p) => new Vector3(...p)),
      false,
      'centripetal',
    );
    c.arcLengthDivisions = 400;
    curves[id] = c;
  }
  return curves;
}

function createStubEngine(seed = 7) {
  const rnd = mulberry32(seed);
  const snapshot: GameSnapshot = {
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
    timeLeft: 45,
  };
  let marbles: M[] = [];
  let nextId = 1;
  let spawnIn = 0.2;
  let acc = 0;
  let mode: 'off' | 'attract' | 'run' | 'replay' = 'off';
  let replayLeft = 0;
  const binFill: Record<BinId, number> = { yellow: 0, white: 0, red: 0 };
  const listeners = new Set<(e: { id: number; bin: BinId; correct: boolean }) => void>();

  const DT = 1 / 120;
  const G = 9.8;

  function spawn(color?: BinId) {
    if (marbles.length >= MAX_MARBLES) return;
    const c: BinId = color ?? (['yellow', 'white', 'red'] as const)[Math.floor(rnd() * 3)];
    const [hx, hy, hz] = HOPPER.pos;
    const ang = rnd() * Math.PI * 2;
    marbles.push({
      id: nextId++,
      color: c,
      phase: 'hopper',
      track: 'chute',
      s: 0,
      speed: 0,
      pos: new Vector3(hx + Math.cos(ang) * 0.12, hy + 0.12, hz + Math.sin(ang) * 0.12),
      vel: new Vector3(0, 0, 0),
      restT: 0,
      rest: new Vector3(),
      planned: {},
    });
  }

  function flip(gate: GateId) {
    snapshot.gates[gate] = snapshot.gates[gate] === 'left' ? 'right' : 'left';
  }

  function enterBin(m: M, bin: BinId) {
    m.phase = 'fall';
    m.bin = bin;
    const [bx, by, bz] = BIN_POS[bin];
    const k = binFill[bin]++ % 12;
    const col = k % 3;
    const row = Math.floor(k / 3) % 2;
    m.rest.set(
      bx + (col - 1) * 0.2,
      by - BIN_SIZE[1] + MARBLE_R + 0.04 + Math.floor(k / 6) * MARBLE_R * 1.6,
      bz + (row - 0.5) * 0.2,
    );
    m.vel.set(0, -0.6, 0);
    const correct = bin === m.color;
    if (!correct && mode !== 'replay') snapshot.flash[bin] = 0.25;
    if (mode === 'run') {
      if (correct) {
        snapshot.streak++;
        snapshot.score += 10 * (snapshot.streak >= 16 ? 3 : snapshot.streak >= 8 ? 2 : 1);
      } else snapshot.streak = 0;
    }
    listeners.forEach((fn) => fn({ id: m.id, bin, correct }));
  }

  function step(dt: number) {
    const ramp = mode === 'run' ? Math.min(1, snapshot.t / 45) : 0.35;
    if (mode === 'attract' || mode === 'run') {
      spawnIn -= dt;
      if (spawnIn <= 0) {
        spawn();
        spawnIn = 1.1 - 0.68 * ramp;
      }
    }
    const curvesById = getCurves();
    for (const m of marbles) {
      if (m.phase === 'hopper') {
        // fall and swirl to the hopper exit
        const ex = new Vector3(...HOPPER.exit);
        m.pos.lerp(ex, Math.min(1, dt * 5));
        if (m.pos.distanceTo(ex) < 0.03) {
          m.phase = 'track';
          m.track = 'chute';
          m.s = 0;
          m.speed = 0.9;
        }
      } else if (m.phase === 'track') {
        const c = curvesById[m.track];
        const len = c.getLength();
        const tangent = c.getTangentAt(Math.min(1, m.s / len));
        m.speed = Math.min(2.4 * (1 + 0.35 * ramp), m.speed + Math.max(0.2, -tangent.y) * G * 0.18 * dt);
        m.s += m.speed * dt;
        // Attract auto-player: decide 180-320 ms before the gate.
        if (mode === 'attract' && (m.track === 'chute' || m.track === 'A_right')) {
          const gate: GateId = m.track === 'chute' ? 'A' : 'B';
          const tt = (len - m.s) / Math.max(0.1, m.speed);
          if (!m.planned[gate] && tt < 0.18 + rnd() * 0.14) {
            m.planned[gate] = true;
            const need = NEEDED[m.color][gate] ?? snapshot.gates[gate];
            const want: GateState = rnd() < 0.82 ? need : need === 'left' ? 'right' : 'left';
            if (snapshot.gates[gate] !== want) flip(gate);
          }
        }
        if (m.s >= len) {
          const over = m.s - len;
          if (m.track === 'chute') {
            m.track = snapshot.gates.A === 'left' ? 'A_left' : 'A_right';
            m.s = over;
          } else if (m.track === 'A_right') {
            m.track = snapshot.gates.B === 'left' ? 'B_left' : 'B_right';
            m.s = over;
          } else {
            const bin: BinId = m.track === 'A_left' ? 'yellow' : m.track === 'B_left' ? 'white' : 'red';
            enterBin(m, bin);
            continue;
          }
        }
        const c2 = curvesById[m.track];
        c2.getPointAt(Math.min(1, m.s / c2.getLength()), m.pos);
      } else if (m.phase === 'fall') {
        m.vel.y -= G * dt;
        m.pos.x += (m.rest.x - m.pos.x) * Math.min(1, dt * 10);
        m.pos.z += (m.rest.z - m.pos.z) * Math.min(1, dt * 10);
        m.pos.y += m.vel.y * dt;
        if (m.pos.y <= m.rest.y) {
          m.pos.y = m.rest.y;
          m.phase = 'rest';
          m.restT = 0;
        }
      } else {
        m.restT += dt;
      }
    }
    marbles = marbles.filter((m) => !(m.phase === 'rest' && m.restT > 1.6));
    for (const k of ['A', 'B'] as GateId[]) {
      const target = snapshot.gates[k] === 'left' ? 0 : 1;
      const cur = snapshot.gateAnim[k];
      const d = target - cur;
      // 90 ms to target, no overshoot
      snapshot.gateAnim[k] = Math.abs(d) < 0.002 ? target : cur + Math.sign(d) * Math.min(Math.abs(d), dt / 0.09);
    }
    for (const b of Object.keys(snapshot.flash) as BinId[]) {
      const left = (snapshot.flash[b] ?? 0) - dt;
      if (left <= 0) delete snapshot.flash[b];
      else snapshot.flash[b] = left;
    }
    snapshot.t += dt;
    if (mode === 'run') {
      snapshot.timeLeft = Math.max(0, 45 - snapshot.t);
      if (snapshot.timeLeft <= 0) {
        mode = 'off';
        snapshot.phase = 'ended';
      }
    }
    if (mode === 'replay') {
      replayLeft -= dt;
    }
  }

  function write() {
    const n = Math.min(marbles.length, MAX_MARBLES);
    snapshot.count = n;
    for (let i = 0; i < n; i++) {
      const m = marbles[i];
      snapshot.pos[i * 3] = m.pos.x;
      snapshot.pos[i * 3 + 1] = m.pos.y;
      snapshot.pos[i * 3 + 2] = m.pos.z;
      snapshot.color[i] = BIN_INDEX[m.color];
    }
  }

  return {
    snapshot,
    tick(dtReal: number, speed = 1) {
      acc += Math.min(0.1, dtReal) * speed;
      while (acc >= DT) {
        step(DT);
        acc -= DT;
      }
      write();
    },
    flip,
    start() {
      marbles = [];
      mode = 'run';
      snapshot.t = 0;
      snapshot.score = 0;
      snapshot.streak = 0;
      snapshot.phase = 'running';
    },
    stop() {
      mode = 'off';
      snapshot.phase = 'idle';
    },
    startAttract() {
      if (mode === 'attract') return;
      mode = 'attract';
      snapshot.phase = 'idle';
    },
    /** Replays one marble going wrong at the near-miss gate. Stub: synthesised, not from a log. */
    replay(trace: NearMiss['trace'], gate: GateId = 'B') {
      marbles = [];
      mode = 'replay';
      replayLeft = trace.toT - trace.fromT;
      snapshot.gates.A = 'right';
      snapshot.gates.B = 'right';
      snapshot.gateAnim.A = 1;
      snapshot.gateAnim.B = 1;
      const id = nextId++;
      const start = gate === 'B' ? 'A_right' : 'chute';
      const c = getCurves()[start];
      const m: M = {
        id,
        color: gate === 'B' ? 'white' : 'yellow',
        phase: 'track',
        track: start,
        s: c.getLength() * 0.15,
        speed: 1.4,
        pos: c.getPointAt(0.15),
        vel: new Vector3(),
        restT: -10,
        rest: new Vector3(),
        planned: {},
      };
      marbles.push(m);
      // The late flip: the gate turns to the needed side just after the marble passed.
      const passT = (c.getLength() * 0.85) / 1.6 + 0.14;
      setTimeout(
        () => {
          if (mode === 'replay') snapshot.gates[gate] = 'left';
        },
        (passT / 0.35) * 1000,
      );
      return replayLeft;
    },
    get mode() {
      return mode;
    },
    onBinned(fn: (e: { id: number; bin: BinId; correct: boolean }) => void) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };
}

export type StubEngine = ReturnType<typeof createStubEngine>;

// ---------------------------------------------------------------------------------------------------
// store.ts stub — useGameStore holds the engine and its snapshot reference.
// ---------------------------------------------------------------------------------------------------
const engine = createStubEngine(7);

export const useGameStore = create<{ engine: StubEngine; snapshot: GameSnapshot; speed: number }>(() => ({
  engine,
  snapshot: engine.snapshot,
  speed: 1,
}));

// input.ts stub
export function flip(gate: GateId, _source: 'key' | 'pointer' | 'auto' = 'key') {
  void _source;
  useGameStore.getState().engine.flip(gate);
}

// loop.ts stub — B ticks its engine from requestAnimationFrame in /play. The harness uses this.
let raf = 0;
export function startStubLoop() {
  if (raf) return () => {};
  let last = performance.now();
  const loop = (now: number) => {
    const { engine: e, speed } = useGameStore.getState();
    e.tick((now - last) / 1000, speed);
    last = now;
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);
  return () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };
}
