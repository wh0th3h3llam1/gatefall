// Track geometry shared with Agent A (contracts §2, shared-geometry rule). Owner: Agent B.
// Units are metres; the machine stands on the turntable disc at y = 0 and is about 3.4 m tall.
// The numbers are the ones A tuned the meshes to (formerly src/scene/_stubs.ts), so the scene and the
// engine agree. Tracks are marble-CENTRE polylines; both sides follow the centripetal Catmull-Rom curve
// through them (three's CatmullRomCurve3(points, false, 'centripetal')): A draws the rails on it, and the
// engine moves marbles along TRACK_PATHS, a dense arc-length sampling of the same curve.
import type { BinId, GateId } from '../contracts/types';

export type Vec3 = [number, number, number];
export type TrackId = 'chute' | 'A_left' | 'A_right' | 'B_left' | 'B_right';

const X0 = -0.15; // centres the machine on x = 0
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
/** w, h, d */
export const BIN_SIZE: Vec3 = [0.72, 0.5, 0.56];

export const HOPPER = { pos: v(-0.9, 3.32, 0), exit: v(-0.9, 2.98, 0), r: 0.46 } as const;

export const TRACKS: Record<TrackId, Vec3[]> = {
  chute: [HOPPER.exit, v(-0.62, 2.9, 0.06), v(-0.28, 2.8, 0.06), v(-0.05, 2.7, 0), v(0, 2.56, 0), GATE_POS.A],
  A_left: [GATE_POS.A, v(-0.32, 2.12, 0.06), v(-0.85, 1.62, 0.16), v(-1.38, 1.06, 0.1), v(-1.62, 0.78, 0), BIN_POS.yellow],
  A_right: [GATE_POS.A, v(0.32, 2.14, 0.04), v(0.74, 1.86, 0.06), v(1.0, 1.64, 0), v(1.05, 1.48, 0), GATE_POS.B],
  B_left: [GATE_POS.B, v(0.8, 1.1, 0.08), v(0.46, 0.86, 0.12), v(0.3, 0.72, 0), BIN_POS.white],
  B_right: [GATE_POS.B, v(1.32, 1.1, 0.08), v(1.72, 0.86, 0.12), v(1.9, 0.72, 0), BIN_POS.red],
};

export const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

/** Extent of the machine in x/y, for 2D views and camera framing. */
export const BOUNDS = { minX: -2.25, maxX: 2.2, minY: 0, maxY: 3.6 };
export const GATE_BLADE = { length: 0.32, maxAngleDeg: 28 };

// ---------------------------------------------------------------------------------------------------
// Centripetal Catmull-Rom, the same maths as three's CatmullRomCurve3 (non-closed, end points
// extrapolated), without three, so the engine stays pure TS and testable under node --test.
// ---------------------------------------------------------------------------------------------------
function cubic(x0: number, x1: number, x2: number, x3: number, dt0: number, dt1: number, dt2: number, t: number) {
  let t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
  let t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
  t1 *= dt1;
  t2 *= dt1;
  const c2 = -3 * x1 + 3 * x2 - 2 * t1 - t2;
  const c3 = 2 * x1 - 2 * x2 + t1 + t2;
  return x1 + t1 * t + c2 * t * t + c3 * t * t * t;
}

const d2 = (a: Vec3, b: Vec3) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** Point at curve parameter u in [0, 1] (not arc length), like CatmullRomCurve3.getPoint. */
export function catmullRomPoint(points: readonly Vec3[], u: number): Vec3 {
  const l = points.length;
  const p = (l - 1) * u;
  let i = Math.floor(p);
  let w = p - i;
  if (w === 0 && i === l - 1) {
    i = l - 2;
    w = 1;
  }
  const p1 = points[i];
  const p2 = points[i + 1];
  const p0: Vec3 = i > 0 ? points[i - 1] : [2 * points[0][0] - points[1][0], 2 * points[0][1] - points[1][1], 2 * points[0][2] - points[1][2]];
  const p3: Vec3 =
    i + 2 < l ? points[i + 2] : [2 * points[l - 1][0] - points[l - 2][0], 2 * points[l - 1][1] - points[l - 2][1], 2 * points[l - 1][2] - points[l - 2][2]];
  let dt0 = Math.pow(d2(p0, p1), 0.25);
  let dt1 = Math.pow(d2(p1, p2), 0.25);
  let dt2 = Math.pow(d2(p2, p3), 0.25);
  if (dt1 < 1e-4) dt1 = 1;
  if (dt0 < 1e-4) dt0 = dt1;
  if (dt2 < 1e-4) dt2 = dt1;
  return [
    cubic(p0[0], p1[0], p2[0], p3[0], dt0, dt1, dt2, w),
    cubic(p0[1], p1[1], p2[1], p3[1], dt0, dt1, dt2, w),
    cubic(p0[2], p1[2], p2[2], p3[2], dt0, dt1, dt2, w),
  ];
}

export interface Polyline {
  points: readonly Vec3[];
  /** cumulative arc length at each point */
  cum: Float64Array;
  length: number;
}

export function polyline(points: readonly Vec3[]): Polyline {
  const cum = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) cum[i] = cum[i - 1] + Math.sqrt(d2(points[i - 1], points[i]));
  return { points, cum, length: cum[points.length - 1] };
}

/** The curve through `points`, sampled densely (three uses 400 arc-length divisions too). */
export function sampleCurve(points: readonly Vec3[], divisions = 400): Polyline {
  const out: Vec3[] = [];
  for (let k = 0; k <= divisions; k++) out.push(catmullRomPoint(points, k / divisions));
  return polyline(out);
}

/** Writes the point at arc length s into out[o..o+2]. No allocation. */
export function pointAt(p: Polyline, s: number, out: Float32Array, o: number): void {
  const { points, cum } = p;
  if (s <= 0) {
    out[o] = points[0][0];
    out[o + 1] = points[0][1];
    out[o + 2] = points[0][2];
    return;
  }
  // binary search: the first index with cum >= s
  let lo = 1;
  let hi = points.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < s) lo = mid + 1;
    else hi = mid;
  }
  const a = points[lo - 1];
  const b = points[lo];
  const span = cum[lo] - cum[lo - 1];
  const k = span > 0 ? Math.min(1, (s - cum[lo - 1]) / span) : 1;
  out[o] = a[0] + (b[0] - a[0]) * k;
  out[o + 1] = a[1] + (b[1] - a[1]) * k;
  out[o + 2] = a[2] + (b[2] - a[2]) * k;
}

/** What the engine moves marbles along: the same curves A's rails follow. */
export const TRACK_PATHS: Record<TrackId, Polyline> = {
  chute: sampleCurve(TRACKS.chute),
  A_left: sampleCurve(TRACKS.A_left),
  A_right: sampleCurve(TRACKS.A_right),
  B_left: sampleCurve(TRACKS.B_left),
  B_right: sampleCurve(TRACKS.B_right),
};
