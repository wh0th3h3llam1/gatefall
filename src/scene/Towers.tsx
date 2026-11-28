'use client';
// Lab towers. Owner: Agent A. UI_SPEC §2.3.
// Two glass towers, one marble per enrolled player (capped at 400, then k = ceil(n/400) players per marble),
// hex-packed. Converted players are orange (accent), the rest control grey. New marbles drop in (300 ms, ease-out)
// only when the counts increase. Labels are fixed-size DOM through drei <Html>, class `lab-tower-label`.
//
// Draw calls: both towers share one plinth mesh (per-vertex colour, so the winner can turn accent), one glass
// mesh, one marble InstancedMesh (800 slots) and one lid mesh. The brass rims are merged by LabRoom with the
// other static brass (`towerRimParts`).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  BufferAttribute,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshPhysicalMaterial,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import type { EndScreenVariant } from '@/contracts/types';
import { useSceneStore } from './deps';
import { COLORS, getMaterials, makeEnamel, type Quality } from './materials';
import { mergeParts, placed, type Part } from './merge';

export const TOWER_CAP = 400;
export const TOWER_MARBLE_R = 0.055;
export const TOWER_R_IN = 0.3;
const TOWER_R_OUT = 0.33;
const BASE_H = 0.14;

/** Hex close packing inside a cylinder, filled layer by layer (ABAB). Deterministic. */
function packPositions(cap: number, r: number, R: number) {
  const out: number[] = [];
  const pitch = 2 * r * Math.sqrt(2 / 3);
  const lim = R - r;
  let layer = 0;
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  while (out.length / 3 < cap) {
    const ox = layer % 2 ? r : 0;
    const oz = layer % 2 ? r / Math.sqrt(3) : 0;
    const pts: [number, number, number][] = [];
    const J = Math.ceil(lim / (r * Math.sqrt(3))) + 1;
    for (let j = -J; j <= J; j++) {
      for (let i = -J * 2; i <= J * 2; i++) {
        const x = i * 2 * r + (j & 1 ? r : 0) + ox;
        const z = j * Math.sqrt(3) * r + oz;
        if (Math.hypot(x, z) <= lim + 1e-6) pts.push([x, z, rnd()]);
      }
    }
    pts.sort((a, b) => a[2] - b[2]); // fill each layer in a scattered order, like marbles settling
    const y = BASE_H + r + layer * pitch;
    for (const [x, z] of pts) {
      if (out.length / 3 >= cap) break;
      out.push(x, y, z);
    }
    layer++;
  }
  return new Float32Array(out);
}

const PACK = packPositions(TOWER_CAP, TOWER_MARBLE_R, TOWER_R_IN);
const TOP_Y = PACK[(TOWER_CAP - 1) * 3 + 1] + TOWER_MARBLE_R;
export const TOWER_H = TOP_Y + 0.12;

export function towerSpec(n: number, conv: number) {
  const k = Math.max(1, Math.ceil(n / TOWER_CAP));
  const count = Math.min(TOWER_CAP, Math.ceil(n / k));
  const yellow = Math.min(count, Math.round(conv / k));
  return { k, count, yellow };
}

/** The brass rim at each tower's mouth, for LabRoom's merged static brass. */
export function towerRimParts(xs: number[]): Part[] {
  return xs.map((x) => placed(new TorusGeometry(TOWER_R_OUT, 0.016, 10, 64), [x, TOWER_H, 0], [Math.PI / 2, 0, 0]));
}

const YELLOW = new Color(COLORS.accent); // converted (replayed)
const WHITE = new Color(COLORS.control); // enrolled, not converted
const tmpC = new Color();
const m4 = new Matrix4();
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
const nf = new Intl.NumberFormat('en-US');
const DROP = 0.9;

export interface TowerData {
  variant: EndScreenVariant;
  name: string;
  n: number;
  conv: number;
  winner: boolean;
  /** x offset in the Lab room */
  x: number;
}

export interface TowerPairProps {
  towers: [TowerData, TowerData];
  shipped: boolean;
  q: Quality;
  /** Visual-only flag shown in the label when the data is simulated or a fixture. */
  sourceNote?: string;
  showLabel?: boolean;
}

export function TowerPair({ towers, shipped, q, sourceNote, showLabel = true }: TowerPairProps) {
  const m = getMaterials(q);
  const mesh = useRef<InstancedMesh>(null);
  const lid = useRef<Group>(null);
  const [xa, xb] = [towers[0].x, towers[1].x];

  const marbleGeo = useMemo(() => new SphereGeometry(TOWER_MARBLE_R, 16, 12), []);
  const marbleMat = useMemo(
    () => new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
    [],
  );
  const glassH = TOWER_H - BASE_H;
  const glassGeo = useMemo(() => {
    const seg = q === 'high' ? 64 : 40;
    return mergeParts(
      [xa, xb].map((x) =>
        placed(new CylinderGeometry(TOWER_R_OUT, TOWER_R_OUT, glassH, seg, 1, true), [x, BASE_H + glassH / 2, 0]),
      ),
    );
  }, [q, xa, xb, glassH]);
  // plinths: one mesh, per-vertex colour (white, or accent on the shipped winner)
  const plateGeo = useMemo(() => {
    const g = mergeParts(
      [xa, xb].map((x) =>
        placed(new CylinderGeometry(TOWER_R_OUT + 0.07, TOWER_R_OUT + 0.09, BASE_H, 64), [x, BASE_H / 2, 0]),
      ),
    );
    g.setAttribute('color', new BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
    return g;
  }, [xa, xb]);
  const plateMat = useMemo(() => makeEnamel('#ffffff', { vertexColors: true }), []);
  const lidGeo = useMemo(
    () =>
      mergeParts(
        [xa, xb].flatMap((x) => [
          placed(new CylinderGeometry(TOWER_R_OUT + 0.03, TOWER_R_OUT + 0.03, 0.06, 64), [x, 0.03, 0]),
          placed(new SphereGeometry(0.05, 16, 12), [x, 0.1, 0]),
        ]),
      ),
    [xa, xb],
  );
  useEffect(
    () => () => {
      for (const g of [marbleGeo, glassGeo, plateGeo, lidGeo]) g.dispose();
      marbleMat.dispose();
      plateMat.dispose();
    },
    [marbleGeo, glassGeo, plateGeo, lidGeo, marbleMat, plateMat],
  );

  const specs = towers.map((t) => towerSpec(t.n, t.conv));
  const [ca, ya] = [specs[0].count, specs[0].yellow];
  const [cb, yb] = [specs[1].count, specs[1].yellow];

  // drop-in state per tower (start time per marble, −1 = at rest)
  const drops = useRef([new Float32Array(TOWER_CAP).fill(-1), new Float32Array(TOWER_CAP).fill(-1)]);
  const prevCount = useRef([-1, -1]);
  const clock = useRef(0);
  const animating = useRef(false);
  const lidT = useRef(-1); // −1 = not placed yet: snap to the current state on the first frame

  const writeMatrix = (el: InstancedMesh, t: number, i: number, slot: number, lift: number) => {
    const x = t === 0 ? xa : xb;
    m4.makeTranslation(PACK[i * 3] + x, PACK[i * 3 + 1] + lift, PACK[i * 3 + 2]);
    el.setMatrixAt(slot, m4);
  };

  // write matrices and colours when the data changes (not per frame)
  useEffect(() => {
    const el = mesh.current;
    if (!el) return;
    const reduced = useSceneStore.getState().reducedMotion;
    const counts = [ca, cb];
    const yellows = [ya, yb];
    let slot = 0;
    for (let t = 0; t < 2; t++) {
      const count = counts[t];
      const yellow = yellows[t];
      const prev = prevCount.current[t];
      const d = drops.current[t];
      if (prev >= 0 && count > prev && !reduced) {
        for (let i = prev; i < count; i++) d[i] = clock.current + Math.min(0.6, (i - prev) * 0.012);
        animating.current = true;
      }
      prevCount.current[t] = count;
      for (let i = 0; i < count; i++, slot++) {
        const isY = Math.floor(((i + 1) * yellow) / Math.max(1, count)) > Math.floor((i * yellow) / Math.max(1, count));
        el.setColorAt(slot, isY ? YELLOW : WHITE);
        writeMatrix(el, t, i, slot, d[i] >= 0 ? DROP : 0);
      }
    }
    el.count = slot;
    el.instanceMatrix.needsUpdate = true;
    if (el.instanceColor) el.instanceColor.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ca, ya, cb, yb, xa, xb]);

  useEffect(() => {
    const col = plateGeo.attributes.color as BufferAttribute;
    const half = col.count / 2; // merged in order: tower 0's vertices, then tower 1's
    for (let t = 0; t < 2; t++) {
      tmpC.set(shipped && towers[t].winner ? COLORS.accent : COLORS.enamel);
      for (let i = t * half; i < (t + 1) * half; i++) col.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
    }
    col.needsUpdate = true;
  }, [shipped, towers, plateGeo]);

  useFrame((_, dt) => {
    clock.current += dt;
    // shipping: the brass lids drop onto the towers
    const lt = shipped ? 1 : 0;
    if (lid.current && lidT.current !== lt) {
      const reduced = useSceneStore.getState().reducedMotion;
      lidT.current =
        reduced || lidT.current < 0 ? lt : Math.max(0, Math.min(1, lidT.current + (lt ? dt : -dt) / 0.4));
      lid.current.position.y = TOWER_H + 0.7 * (1 - easeOut(lidT.current));
      lid.current.visible = lidT.current > 0;
    }
    if (!animating.current || !mesh.current) return;
    let any = false;
    const el = mesh.current;
    const counts = [ca, cb];
    let slot = 0;
    for (let t = 0; t < 2; t++) {
      const d = drops.current[t];
      for (let i = 0; i < counts[t]; i++, slot++) {
        const t0 = d[i];
        if (t0 < 0) continue;
        const u = (clock.current - t0) / 0.3;
        const e = u <= 0 ? 0 : easeOut(Math.min(1, u));
        writeMatrix(el, t, i, slot, DROP * (1 - e));
        if (u >= 1) d[i] = -1;
        else any = true;
      }
    }
    el.instanceMatrix.needsUpdate = true;
    animating.current = any;
  });

  return (
    <group>
      <mesh geometry={plateGeo} material={plateMat} receiveShadow />
      <mesh geometry={glassGeo} material={m.glass} />
      <instancedMesh ref={mesh} args={[marbleGeo, marbleMat, TOWER_CAP * 2]} frustumCulled={false} />
      <group ref={lid} position={[0, TOWER_H + 0.7, 0]} visible={false}>
        <mesh geometry={lidGeo} material={m.brass} />
      </group>
      {showLabel
        ? towers.map((t, i) => (
            <Html
              key={t.variant}
              position={[t.x, TOWER_H + 0.2, 0]}
              zIndexRange={[5, 0]}
              style={{ pointerEvents: 'none' }}
            >
              <div
                className="lab-tower-label"
                data-variant={t.variant}
                data-shipped={shipped && t.winner ? 'true' : 'false'}
              >
                <span className="lab-tower-label__name">{t.name}</span>
                <span>
                  {nf.format(t.n)} players · {nf.format(t.conv)} replayed
                </span>
                {specs[i].k > 1 ? <span className="lab-tower-label__k">1 marble = {specs[i].k} players</span> : null}
                {sourceNote ? <span className="lab-tower-label__k">{sourceNote}</span> : null}
              </div>
            </Html>
          ))
        : null}
    </group>
  );
}
