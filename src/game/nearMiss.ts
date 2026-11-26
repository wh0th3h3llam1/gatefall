// Near-miss selection (03_AGENT_FRONTEND.md T1). Pure: the same log always gives the same answer.
import type { GateFlip, GateId, GateState, MarbleRec, NearMiss } from '../contracts/types';
import { neededState } from './scoring';

export const LATE_WINDOW_S = 0.5;
export const EARLY_WINDOW_S = 0.3;
export const TRACE_BEFORE_S = 1.6;
export const TRACE_AFTER_S = 0.6;

const secs = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmt = (s: number) => secs.format(s);

interface Candidate {
  kind: 'late' | 'early';
  marble: MarbleRec;
  gate: GateId;
  crossT: number;
  margin: number;
}

/** The gate where a marble's path went wrong, with its crossing. Null if it went the right way. */
export function wrongGate(m: MarbleRec): { gate: GateId; t: number; state: GateState; needed: GateState } | null {
  if (!m.crossedA) return null;
  const needA = neededState(m.color, 'A')!;
  if (m.crossedA.state !== needA) return { gate: 'A', t: m.crossedA.t, state: m.crossedA.state, needed: needA };
  const needB = neededState(m.color, 'B');
  if (needB && m.crossedB && m.crossedB.state !== needB) {
    return { gate: 'B', t: m.crossedB.t, state: m.crossedB.state, needed: needB };
  }
  return null;
}

function trace(crossT: number, m: MarbleRec): NearMiss['trace'] {
  const end = m.binT ?? crossT + 1.2;
  return { fromT: Math.max(0, crossT - TRACE_BEFORE_S), toT: end + TRACE_AFTER_S };
}

function better(a: Candidate, b: Candidate | null): boolean {
  if (!b) return true;
  if (a.margin !== b.margin) return a.margin < b.margin;
  return a.marble.id < b.marble.id;
}

const ms = (s: number) => Math.max(0, Math.round(s * 1000));

export function computeNearMiss(marbles: readonly MarbleRec[], flips: readonly GateFlip[]): NearMiss | null {
  const binned = marbles.filter((m) => m.bin !== undefined);
  const lost = binned.filter((m) => m.correct === false);

  if (lost.length > 0) {
    let best: Candidate | null = null;
    for (const m of lost) {
      const w = wrongGate(m);
      if (!w) continue;
      const gateFlips = flips.filter((f) => f.gate === w.gate);

      // late: the first flip to the needed state after the crossing
      const late = gateFlips.find((f) => f.t > w.t && f.to === w.needed);
      if (late && late.t - w.t <= LATE_WINDOW_S) {
        const c: Candidate = { kind: 'late', marble: m, gate: w.gate, crossT: w.t, margin: late.t - w.t };
        if (better(c, best)) best = c;
      }

      // early: the last flip before the crossing moved the gate away from the needed state
      let last: GateFlip | undefined;
      for (const f of gateFlips) if (f.t <= w.t) last = f;
      if (last && last.to !== w.needed && w.t - last.t <= EARLY_WINDOW_S) {
        const c: Candidate = { kind: 'early', marble: m, gate: w.gate, crossT: w.t, margin: w.t - last.t };
        if (better(c, best)) best = c;
      }
    }

    if (best) {
      const s = fmt(best.margin);
      return {
        kind: best.kind,
        marbleId: best.marble.id,
        gate: best.gate,
        marginMs: ms(best.margin),
        caption:
          best.kind === 'late' ? `Late by ${s} s at gate ${best.gate}` : `Flipped ${s} s too early at gate ${best.gate}`,
        trace: trace(best.crossT, best.marble),
      };
    }

    // No timing miss qualifies: the last lost marble, the gate that was simply set the wrong way.
    const lastLost = lost.reduce((a, b) => ((b.binT ?? 0) > (a.binT ?? 0) || ((b.binT ?? 0) === (a.binT ?? 0) && b.id > a.id) ? b : a));
    const w = wrongGate(lastLost);
    const gate: GateId = w?.gate ?? 'A';
    const crossT = w?.t ?? lastLost.crossedA?.t ?? lastLost.spawnT;
    return {
      kind: 'wrong_way',
      marbleId: lastLost.id,
      gate,
      marginMs: 0,
      caption: `Gate ${gate} was set the wrong way`,
      trace: trace(crossT, lastLost),
    };
  }

  // No losses: the correct marble whose saving flip came closest before its crossing.
  let save: { m: MarbleRec; gate: GateId; crossT: number; margin: number } | null = null;
  for (const m of binned) {
    const crossings: [GateId, { t: number; state: GateState } | undefined][] = [
      ['A', m.crossedA],
      ['B', neededState(m.color, 'B') ? m.crossedB : undefined],
    ];
    for (const [gate, c] of crossings) {
      if (!c) continue;
      let last: GateFlip | undefined;
      for (const f of flips) if (f.gate === gate && f.t <= c.t) last = f;
      if (!last || last.to !== c.state) continue;
      const margin = c.t - last.t;
      if (!save || margin < save.margin || (margin === save.margin && m.id < save.m.id)) {
        save = { m, gate, crossT: c.t, margin };
      }
    }
  }
  if (!save) return null;
  return {
    kind: 'closest_save',
    marbleId: save.m.id,
    gate: save.gate,
    marginMs: ms(save.margin),
    caption: `Closest call: flipped ${fmt(save.margin)} s before it arrived`,
    trace: trace(save.crossT, save.m),
  };
}
