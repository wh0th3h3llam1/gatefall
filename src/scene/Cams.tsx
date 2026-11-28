'use client';
// Brass cams: the odds, drawn from Flagsmith's numbers. Owner: Agent A. UI_SPEC §2.3.
// Each cam is a lathe whose profile is the Beta(conv+1, n−conv+1) density of that arm's replay rate:
// height = rate (both cams share one range), radius = density (both share one scale). A tall bulge = a higher
// rate; a fat, narrow bulge = more certainty. Static in the Lab (a single turn when the data changes);
// a slow turn in story mode.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, Group, LatheGeometry, Vector2 } from 'three';
import { useSceneStore } from './deps';
import { getMaterials, type Quality } from './materials';
import { placed, type Part } from './merge';

const CAM_H = 1.25;
const CAM_R = 0.36;
const CAM_MIN_R = 0.035;
const SAMPLES = 64;

// Lanczos log-gamma
function lgamma(x: number): number {
  const g = 7;
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (x < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  x -= 1;
  let a = c[0];
  const t = x + g + 0.5;
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

export function betaPdf(p: number, a: number, b: number) {
  if (p <= 0 || p >= 1) return 0;
  const lnB = lgamma(a) + lgamma(b) - lgamma(a + b);
  return Math.exp((a - 1) * Math.log(p) + (b - 1) * Math.log(1 - p) - lnB);
}

export interface Arm {
  n: number;
  conv: number;
}

/** Shared rate range covering both posteriors (mean ± 4.5 sd), so the two cams are comparable. */
export function camRange(arms: Arm[]): [number, number] {
  let lo = 1;
  let hi = 0;
  for (const { n, conv } of arms) {
    if (n <= 0) continue; // empty arms don't widen the shared range
    const a = conv + 1;
    const b = n - conv + 1;
    const mean = a / (a + b);
    const sd = Math.sqrt((a * b) / ((a + b) ** 2 * (a + b + 1)));
    lo = Math.min(lo, mean - 4.5 * sd);
    hi = Math.max(hi, mean + 4.5 * sd);
  }
  if (lo > hi) return [0, 1]; // no data on either arm
  return [Math.max(0, lo), Math.min(1, hi)];
}

export function camProfile(arm: Arm, range: [number, number], peak: number): Vector2[] {
  const a = arm.conv + 1;
  const b = arm.n - arm.conv + 1;
  const pts: Vector2[] = [new Vector2(0, 0)];
  if (arm.n <= 0) {
    // no players yet: the flat Beta(1,1) prior would draw a full-width cylinder; show a bare spindle instead
    for (let i = 0; i <= SAMPLES; i++) pts.push(new Vector2(CAM_MIN_R, (i / SAMPLES) * CAM_H));
    pts.push(new Vector2(0, CAM_H));
    return pts;
  }
  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const p = range[0] + (range[1] - range[0]) * t;
    const r = CAM_MIN_R + (CAM_R - CAM_MIN_R) * (betaPdf(p, a, b) / peak);
    pts.push(new Vector2(r, t * CAM_H));
  }
  pts.push(new Vector2(0, CAM_H));
  return pts;
}

export function peakDensity(arms: Arm[], range: [number, number]) {
  let peak = 1e-9;
  for (const { n, conv } of arms) {
    if (n <= 0) continue; // an empty arm draws a bare spindle (camProfile) and must not set the scale
    for (let i = 0; i <= SAMPLES; i++) {
      const p = range[0] + ((range[1] - range[0]) * i) / SAMPLES;
      peak = Math.max(peak, betaPdf(p, conv + 1, n - conv + 1));
    }
  }
  return peak;
}

/** The cam's static foot (ink) and spindle (dark brass), for LabRoom's merged static meshes. */
export function camStaticParts([x, y, z]: [number, number, number]): { ink: Part[]; brassDark: Part[] } {
  return {
    ink: [placed(new CylinderGeometry(0.16, 0.19, 0.12, 40), [x, y + 0.06, z])],
    brassDark: [placed(new CylinderGeometry(0.014, 0.014, CAM_H + 0.2, 10), [x, y + 0.12 + (CAM_H + 0.2) / 2, z])],
  };
}

interface CamProps {
  arm: Arm;
  range: [number, number];
  peak: number;
  position: [number, number, number];
  q: Quality;
}

export function Cam({ arm, range, peak, position, q }: CamProps) {
  const m = getMaterials(q);
  const g = useRef<Group>(null);
  const spin = useRef(0);
  const geo = useMemo(
    () => new LatheGeometry(camProfile(arm, range, peak), q === 'high' ? 96 : 32),
    // memoised on n/conv and the shared scale
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [arm.n, arm.conv, range[0], range[1], peak, q],
  );
  useEffect(() => () => geo.dispose(), [geo]);
  useEffect(() => {
    if (!useSceneStore.getState().reducedMotion) spin.current = 1;
  }, [geo]);
  useFrame((_, dt) => {
    if (!g.current) return;
    const st = useSceneStore.getState();
    if (st.reducedMotion) return;
    if (spin.current > 0) {
      // one quarter turn when the data changes, 1.2 s ease-out
      const before = spin.current;
      spin.current = Math.max(0, spin.current - dt / 1.2);
      const e = (x: number) => 1 - Math.pow(1 - x, 3);
      g.current.rotation.y += (e(1 - spin.current) - e(1 - before)) * (Math.PI / 2);
    } else if (st.mode === 'story') {
      g.current.rotation.y += dt * 0.25;
    }
  });
  // the foot and spindle are merged into LabRoom's static meshes (camStaticParts)
  return (
    <group position={position}>
      <group ref={g} position={[0, 0.2, 0]}>
        <mesh geometry={geo} material={m.brass} />
      </group>
    </group>
  );
}
