'use client';
// Game marbles. Owner: Agent A. One InstancedMesh per pattern (3 draw calls, MAX_MARBLES each).
// Every frame: read the engine snapshot in useFrame and write matrices. No React state per frame.
// The scene adds only: rolling rotation (from travel) and a squash on bin landing (y 0.85 → 1, 90 ms).
import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Matrix4, Quaternion, SphereGeometry, Vector3 } from 'three';
import { BINS, MAX_MARBLES } from '@/contracts/types';
import { BIN_POS, BIN_SIZE, MARBLE_R, getSnapshot, useSceneStore } from './deps';
import { makeMarbleMaterial } from './materials';
import { marbleTexture } from './textures';

const SQUASH_S = 0.09;

interface SlotState {
  x: Float32Array; // previous positions
  y: Float32Array;
  z: Float32Array;
  vy: Float32Array;
  q: Quaternion[];
  squash: Float32Array; // seconds left
  inBin: Uint8Array;
  n: number;
}

function makeSlots(): SlotState {
  return {
    x: new Float32Array(MAX_MARBLES),
    y: new Float32Array(MAX_MARBLES),
    z: new Float32Array(MAX_MARBLES),
    vy: new Float32Array(MAX_MARBLES),
    q: Array.from({ length: MAX_MARBLES }, () => new Quaternion()),
    squash: new Float32Array(MAX_MARBLES),
    inBin: new Uint8Array(MAX_MARBLES),
    n: 0,
  };
}

const UP = new Vector3(0, 1, 0);
const d = new Vector3();
const axis = new Vector3();
const dq = new Quaternion();
const m4 = new Matrix4();
const pos = new Vector3();
const scl = new Vector3();
const used = new Uint8Array(MAX_MARBLES);

function inBinAt(x: number, y: number, z: number) {
  for (const b of BINS) {
    const [bx, by, bz] = BIN_POS[b];
    if (Math.abs(x - bx) < BIN_SIZE[0] / 2 && Math.abs(z - bz) < BIN_SIZE[2] / 2 && y < by && y > by - BIN_SIZE[1])
      return true;
  }
  return false;
}

export function Marbles({ castShadow = true }: { castShadow?: boolean }) {
  const geo = useMemo(() => new SphereGeometry(MARBLE_R, 32, 20), []);
  const mats = useMemo(() => BINS.map((b) => makeMarbleMaterial(marbleTexture(b))), []);
  const refs = useRef<(InstancedMesh | null)[]>([null, null, null]);
  // previous-frame state, re-associated by nearest position so engine compaction never jumps a pattern
  const prev = useRef<SlotState>(makeSlots());
  const next = useRef<SlotState>(makeSlots());

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const s = getSnapshot();
    const reduced = useSceneStore.getState().reducedMotion;
    const P = prev.current;
    const N = next.current;
    const n = Math.min(s.count, MAX_MARBLES);
    used.fill(0);
    const counts = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = s.pos[i * 3];
      const y = s.pos[i * 3 + 1];
      const z = s.pos[i * 3 + 2];
      // find this marble's previous slot (nearest unused within 0.3 m)
      let best = -1;
      let bestD = 0.09;
      for (let j = 0; j < P.n; j++) {
        if (used[j]) continue;
        const dx = P.x[j] - x;
        const dy = P.y[j] - y;
        const dz = P.z[j] - z;
        const dd = dx * dx + dy * dy + dz * dz;
        if (dd < bestD) {
          bestD = dd;
          best = j;
        }
      }
      const q = N.q[i];
      let vy = 0;
      let squash = 0;
      let wasIn = 0;
      if (best >= 0) {
        used[best] = 1;
        q.copy(P.q[best]);
        d.set(x - P.x[best], y - P.y[best], z - P.z[best]);
        vy = dt > 0 ? d.y / dt : 0;
        squash = Math.max(0, P.squash[best] - dt);
        wasIn = P.inBin[best];
        const dist = d.length();
        if (dist > 1e-5) {
          axis.crossVectors(UP, d);
          if (axis.lengthSq() > 1e-10) {
            axis.normalize();
            dq.setFromAxisAngle(axis, dist / MARBLE_R);
            q.premultiply(dq);
          }
        }
        // landing: inside a bin and the fall just stopped
        const inBin = inBinAt(x, y, z) ? 1 : 0;
        if (inBin && P.vy[best] < -0.8 && vy > -0.2 && !reduced) squash = SQUASH_S;
        wasIn = inBin;
      } else {
        q.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random()).normalize();
      }
      N.x[i] = x;
      N.y[i] = y;
      N.z[i] = z;
      N.vy[i] = vy;
      N.squash[i] = squash;
      N.inBin[i] = wasIn;

      const c = s.color[i] % 3;
      const mesh = refs.current[c];
      if (!mesh) continue;
      const k = squash > 0 ? 1 - squash / SQUASH_S : 1; // 0 → 1 over 90 ms
      const sy = 0.85 + 0.15 * k;
      const sxz = 1 + (1 - sy) * 0.5;
      pos.set(x, y - (1 - sy) * MARBLE_R, z);
      scl.set(sxz, sy, sxz);
      m4.compose(pos, q, scl);
      mesh.setMatrixAt(counts[c]++, m4);
    }
    N.n = n;
    // swap buffers
    prev.current = N;
    next.current = P;
    for (let c = 0; c < 3; c++) {
      const mesh = refs.current[c];
      if (!mesh) continue;
      mesh.count = counts[c];
      mesh.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      {mats.map((mat, i) => (
        <instancedMesh
          key={i}
          ref={(el) => {
            refs.current[i] = el;
            if (el) el.count = 0;
          }}
          args={[geo, mat, MAX_MARBLES]}
          castShadow={castShadow}
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
