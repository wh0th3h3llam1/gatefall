// Track geometry shared with Agent A (contracts §2, shared-geometry rule).
// Units are metres. The machine stands on y = 0 and is about 3.2 m tall. Everything lies on z = 0
// (the machine faces the camera); A may give rails depth but must keep marble centres on these lines.
// Owner: Agent B. A's meshes import these numbers and never hard-code their own.

export type Vec3 = readonly [number, number, number];

export const MARBLE_R = 0.09;
export const MACHINE_HEIGHT = 3.2;

/** Named nodes of the machine. */
export const NODES = {
  hopperExit: [0, 3.0, 0],
  gateA: [0, 2.3, 0],
  gateB: [0.7, 1.35, 0],
  binYellow: [-0.95, 0.28, 0],
  binWhite: [0.25, 0.28, 0],
  binRed: [1.2, 0.28, 0],
} as const satisfies Record<string, Vec3>;

/** Hopper (above the exit), gate pivots and bin mouths, for meshes. */
export const HOPPER = { center: [0, 3.18, 0] as Vec3, radius: 0.34, height: 0.36 };
export const GATE_PIVOTS = { A: NODES.gateA, B: NODES.gateB } as const;
export const GATE_BLADE = { length: 0.32, maxAngleDeg: 28 };
export const BIN_MOUTHS = { yellow: NODES.binYellow, white: NODES.binWhite, red: NODES.binRed } as const;
export const BIN_SIZE = { width: 0.5, height: 0.42, depth: 0.42 };

/** Track segments as polylines (marble-centre paths). Each starts where the previous one ends. */
export const SEGMENTS = {
  /** hopper exit → gate A */
  chute: [NODES.hopperExit, [0, 2.65, 0], NODES.gateA],
  /** gate A left → yellow bin */
  aLeft: [NODES.gateA, [-0.42, 1.95, 0], [-0.8, 1.2, 0], [-0.95, 0.7, 0], NODES.binYellow],
  /** gate A right → gate B */
  aRight: [NODES.gateA, [0.36, 1.95, 0], [0.62, 1.6, 0], NODES.gateB],
  /** gate B left → white bin */
  bLeft: [NODES.gateB, [0.42, 0.95, 0], [0.28, 0.6, 0], NODES.binWhite],
  /** gate B right → red bin */
  bRight: [NODES.gateB, [1.0, 0.95, 0], [1.18, 0.6, 0], NODES.binRed],
} as const satisfies Record<string, readonly Vec3[]>;

export type SegmentId = keyof typeof SEGMENTS;

/** Bounds of everything above, for 2D views and camera framing. */
export const BOUNDS = { minX: -1.35, maxX: 1.6, minY: 0, maxY: 3.45 };

export interface Polyline {
  points: readonly Vec3[];
  /** cumulative arc length at each point */
  cum: Float64Array;
  length: number;
}

export function polyline(points: readonly Vec3[]): Polyline {
  const cum = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    cum[i] = cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return { points, cum, length: cum[points.length - 1] };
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
  let i = 1;
  while (i < points.length - 1 && cum[i] < s) i++;
  const a = points[i - 1];
  const b = points[i];
  const span = cum[i] - cum[i - 1];
  const k = span > 0 ? Math.min(1, (s - cum[i - 1]) / span) : 1;
  out[o] = a[0] + (b[0] - a[0]) * k;
  out[o + 1] = a[1] + (b[1] - a[1]) * k;
  out[o + 2] = a[2] + (b[2] - a[2]) * k;
}

export const PATHS: Record<SegmentId, Polyline> = {
  chute: polyline(SEGMENTS.chute),
  aLeft: polyline(SEGMENTS.aLeft),
  aRight: polyline(SEGMENTS.aRight),
  bLeft: polyline(SEGMENTS.bLeft),
  bRight: polyline(SEGMENTS.bRight),
};
