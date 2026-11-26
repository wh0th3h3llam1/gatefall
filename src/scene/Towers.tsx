'use client';
// Lab towers. Owner: Agent A. UI_SPEC §2.3.
// Two glass towers, one marble per enrolled player (capped at 400, then k = ceil(n/400) players per marble),
// hex-packed. Converted players are yellow, the rest enamel white. New marbles drop in (300 ms, ease-out)
// only when the counts increase. Labels are fixed-size DOM through drei <Html>, class `lab-tower-label`.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import {
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  MeshPhysicalMaterial,
  SphereGeometry,
  Vector3,
} from 'three';
import type { EndScreenVariant } from '@/contracts/types';
import { useSceneStore } from './deps';
import { COLORS, getMaterials, makeEnamel, type Quality } from './materials';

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

const YELLOW = new Color(COLORS.accent);
const WHITE = new Color(COLORS.enamelMarble);
const m4 = new Matrix4();
const v = new Vector3();
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);
const nf = new Intl.NumberFormat('en-US');

export interface TowerProps {
  variant: EndScreenVariant;
  name: string;
  n: number;
  conv: number;
  shipped: boolean;
  winner: boolean;
  position: [number, number, number];
  q: Quality;
  /** Visual-only flag shown in the label when the data is simulated or a fixture. */
  sourceNote?: string;
  showLabel?: boolean;
}

export function Tower({
  variant,
  name,
  n,
  conv,
  shipped,
  winner,
  position,
  q,
  sourceNote,
  showLabel = true,
}: TowerProps) {
  const m = getMaterials(q);
  const mesh = useRef<InstancedMesh>(null);
  const lid = useRef<Group>(null);
  const geo = useMemo(() => new SphereGeometry(TOWER_MARBLE_R, 16, 12), []);
  const mat = useMemo(() => new MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), []);
  const glassGeo = useMemo(
    () => new CylinderGeometry(TOWER_R_OUT, TOWER_R_OUT, TOWER_H - BASE_H, q === 'high' ? 64 : 40, 1, true),
    [q],
  );
  const plate = useMemo(() => makeEnamel(COLORS.enamel), []);
  const { k, count, yellow } = towerSpec(n, conv);
  const drops = useRef<Float32Array>(new Float32Array(TOWER_CAP).fill(-1));
  const prevCount = useRef(-1);
  const clock = useRef(0);
  const animating = useRef(false);
  const lidT = useRef(shipped ? 1 : 0);

  // write matrices and colours when the data changes (not per frame)
  useEffect(() => {
    const el = mesh.current;
    if (!el) return;
    const reduced = useSceneStore.getState().reducedMotion;
    const prev = prevCount.current;
    if (prev >= 0 && count > prev && !reduced) {
      for (let i = prev; i < count; i++) drops.current[i] = clock.current + Math.min(0.6, (i - prev) * 0.012);
      animating.current = true;
    }
    prevCount.current = count;
    for (let i = 0; i < count; i++) {
      const isY = Math.floor(((i + 1) * yellow) / Math.max(1, count)) > Math.floor((i * yellow) / Math.max(1, count));
      el.setColorAt(i, isY ? YELLOW : WHITE);
      const dropping = drops.current[i] >= 0;
      v.set(PACK[i * 3], PACK[i * 3 + 1] + (dropping ? 0.9 : 0), PACK[i * 3 + 2]);
      m4.makeTranslation(v);
      el.setMatrixAt(i, m4);
    }
    el.count = count;
    el.instanceMatrix.needsUpdate = true;
    if (el.instanceColor) el.instanceColor.needsUpdate = true;
  }, [count, yellow]);

  useEffect(() => {
    plate.color.set(shipped && winner ? COLORS.accent : COLORS.enamel);
  }, [shipped, winner, plate]);

  useFrame((_, dt) => {
    clock.current += dt;
    // shipping: the brass lid drops onto the tower
    const lt = shipped ? 1 : 0;
    if (lid.current && lidT.current !== lt) {
      const reduced = useSceneStore.getState().reducedMotion;
      lidT.current = reduced ? lt : Math.max(0, Math.min(1, lidT.current + (lt ? dt : -dt) / 0.4));
      const e = easeOut(lidT.current);
      lid.current.position.y = TOWER_H + 0.7 * (1 - e);
      lid.current.visible = lidT.current > 0;
    }
    if (!animating.current || !mesh.current) return;
    let any = false;
    const el = mesh.current;
    for (let i = 0; i < count; i++) {
      const t0 = drops.current[i];
      if (t0 < 0) continue;
      const t = (clock.current - t0) / 0.3;
      const e = t <= 0 ? 0 : easeOut(Math.min(1, t));
      v.set(PACK[i * 3], PACK[i * 3 + 1] + 0.9 * (1 - e), PACK[i * 3 + 2]);
      m4.makeTranslation(v);
      el.setMatrixAt(i, m4);
      if (t >= 1) drops.current[i] = -1;
      else any = true;
    }
    el.instanceMatrix.needsUpdate = true;
    animating.current = any;
  });

  const glassH = TOWER_H - BASE_H;
  return (
    <group position={position}>
      {/* plinth plate: turns accent on the winner once shipped */}
      <mesh position={[0, BASE_H / 2, 0]} material={plate} castShadow receiveShadow>
        <cylinderGeometry args={[TOWER_R_OUT + 0.07, TOWER_R_OUT + 0.09, BASE_H, 64]} />
      </mesh>
      <mesh position={[0, BASE_H + glassH / 2, 0]} geometry={glassGeo} material={m.glass} />
      <mesh position={[0, TOWER_H, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.brass}>
        <torusGeometry args={[TOWER_R_OUT, 0.016, 10, 64]} />
      </mesh>
      <instancedMesh ref={mesh} args={[geo, mat, TOWER_CAP]} castShadow={q === 'high'} frustumCulled={false} />
      <group ref={lid} position={[0, TOWER_H + 0.7, 0]} visible={shipped}>
        <mesh position={[0, 0.03, 0]} material={m.brass} castShadow>
          <cylinderGeometry args={[TOWER_R_OUT + 0.03, TOWER_R_OUT + 0.03, 0.06, 64]} />
        </mesh>
        <mesh position={[0, 0.1, 0]} material={m.brass}>
          <sphereGeometry args={[0.05, 16, 12]} />
        </mesh>
      </group>
      {showLabel ? (
        <Html position={[0, TOWER_H + 0.2, 0]} zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="lab-tower-label" data-variant={variant} data-shipped={shipped && winner ? 'true' : 'false'}>
            <span className="lab-tower-label__name">{name}</span>
            <span>
              {nf.format(n)} players · {nf.format(conv)} replayed
            </span>
            {k > 1 ? <span className="lab-tower-label__k">1 marble = {k} players</span> : null}
            {sourceNote ? <span className="lab-tower-label__k">{sourceNote}</span> : null}
          </div>
        </Html>
      ) : null}
    </group>
  );
}
