'use client';
// Story camera. Owner: Agent A. UI_SPEC §6/§7.
// story: damp toward STATION poses interpolated by storyProgress (or toward sceneStore.station when the
//        How-it-works slider moved last). Lab: sceneStore.station. Play: a fixed, aspect-fitted framing.
// endscreen + replay: a 600 ms ease-in-out push to the near-miss gate.
// Reduced motion: no flight; the camera cuts to the nearest station (B's <StationCut/> crossfades the DOM).
import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { easing } from 'maath';
import { PerspectiveCamera, Vector3 } from 'three';
import { STORY_ORDER } from '@/contracts/stations';
import type { Station } from '@/contracts/types';
import { GATE_POS, useSceneStore, type Vec3 } from './deps';

export interface Pose {
  pos: Vec3;
  target: Vec3;
  /** Screen-space shift of the subject, in viewport fractions: +x moves it right, +y moves it up. */
  shift: [number, number];
}

/**
 * Tuned station poses. The keys are the contract's (src/contracts/stations.ts); the numbers are A's.
 * Contract request in PROGRESS.md: copy pos/target into STATIONS. `shift` is A-only (how-it-works puts the
 * canvas in the right half, the machine room text sits left).
 */
export const STATION_POSES: Record<Station, Pose> = {
  hopper: { pos: [7.2, 6.6, 15.8], target: [0.05, 1.75, 0], shift: [0, 0.07] },
  gate: { pos: [2.1, 3.0, 4.9], target: [0.0, 2.05, 0], shift: [0.24, 0] },
  split: { pos: [-2.9, 1.95, 5.6], target: [0.45, 0.95, 0], shift: [0.24, 0] },
  towers: { pos: [0.9, 3.0, -11.4], target: [0, 1.15, -2.6], shift: [0.14, 0] },
  lever: { pos: [-5.0, 2.0, -7.4], target: [-2.35, 0.95, -2.6], shift: [0.2, 0] },
};

/** /lab: the rail sits left of the canvas, so the subject is centred and the lever is in frame. */
export const LAB_POSES: Partial<Record<Station, Pose>> = {
  towers: { pos: [1.4, 3.3, -13.0], target: [-0.3, 1.45, -2.6], shift: [0, 0] },
  lever: { pos: [-4.4, 2.2, -8.6], target: [-2.0, 0.95, -2.6], shift: [0, 0] },
};

/** /play framing: the whole machine, aspect-fitted. */
export const PLAY_POSE: Pose = { pos: [0, 2.15, 9.4], target: [0.05, 1.72, 0], shift: [0, 0] };

export function replayPose(gate: 'A' | 'B'): Pose {
  const [x, y, z] = GATE_POS[gate];
  // close enough to read the blade, wide enough to keep the marble's path to the bins in frame
  return { pos: [x + 0.7, y + 0.45, z + 4.3], target: [x - 0.05, y - 0.45, z], shift: [0.2, 0] };
}

/** Read by Stage for window.__gf.scene. */
export const rigState = { station: 'hopper' as Station | 'play' | 'replay' };

const easeInOut = (t: number) => (t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2); // quart, ≈ --ease-in-out
const smooth = (t: number) => t * t * (3 - 2 * t);

const tmpA = new Vector3();
const tmpB = new Vector3();

/** Cylindrical lerp around the turntable axis, so moves orbit the machine instead of cutting through it. */
function lerpOrbit(a: Vec3, b: Vec3, t: number, out: Vector3) {
  const ra = Math.hypot(a[0], a[2]);
  const rb = Math.hypot(b[0], b[2]);
  const ta = Math.atan2(a[0], a[2]);
  let tb = Math.atan2(b[0], b[2]);
  if (tb - ta > Math.PI) tb -= Math.PI * 2;
  if (ta - tb > Math.PI) tb += Math.PI * 2;
  const r = ra + (rb - ra) * t;
  const th = ta + (tb - ta) * t;
  out.set(Math.sin(th) * r, a[1] + (b[1] - a[1]) * t, Math.cos(th) * r);
  return out;
}

function lerp3(a: Vec3, b: Vec3, t: number, out: Vector3) {
  return out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

interface Live {
  pos: Vector3;
  target: Vector3;
  shift: [number, number];
}

/** Fit: on narrow screens pull the camera back along its view line and centre the subject. */
function fitToAspect(pose: Live, aspect: number) {
  if (aspect < 1.3) {
    const k = Math.min(2.3, Math.pow(1.3 / aspect, 0.95));
    tmpA.copy(pose.pos).sub(pose.target).multiplyScalar(k);
    pose.pos.copy(pose.target).add(tmpA);
  }
  if (aspect < 1) pose.shift[0] = 0;
}

export function useCameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const lookAt = useRef(new Vector3(...PLAY_POSE.target));
  const shift = useRef<[number, number]>([0, 0]);
  const driver = useRef<'progress' | 'station'>('progress');
  const first = useRef(true);
  const lastKey = useRef<string>('');
  const push = useRef<{ t: number; from: Live } | null>(null);
  const goal = useRef<Live>({ pos: new Vector3(), target: new Vector3(), shift: [0, 0] });

  useEffect(
    () =>
      useSceneStore.subscribe((s, p) => {
        if (s.station !== p.station) driver.current = 'station';
        if (s.storyProgress !== p.storyProgress) driver.current = 'progress';
      }),
    [],
  );

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.1, dtRaw);
    const st = useSceneStore.getState();
    const g = goal.current;
    let key = '';

    if (st.mode === 'endscreen' && st.replay) {
      const p = replayPose(st.replay.gate);
      g.pos.set(...p.pos);
      g.target.set(...p.target);
      g.shift = [...p.shift];
      key = 'replay';
    } else if (st.mode === 'play' || st.mode === 'endscreen') {
      g.pos.set(...PLAY_POSE.pos);
      g.target.set(...PLAY_POSE.target);
      g.shift = [...PLAY_POSE.shift];
      key = 'play';
    } else if (st.mode === 'story' && driver.current === 'progress') {
      const f = Math.max(0, Math.min(1, st.storyProgress)) * (STORY_ORDER.length - 1);
      if (st.reducedMotion) {
        const s = STATION_POSES[STORY_ORDER[Math.round(f)]];
        g.pos.set(...s.pos);
        g.target.set(...s.target);
        g.shift = [...s.shift];
        key = STORY_ORDER[Math.round(f)];
      } else {
        const i = Math.min(STORY_ORDER.length - 2, Math.floor(f));
        const t = smooth(f - i);
        const a = STATION_POSES[STORY_ORDER[i]];
        const b = STATION_POSES[STORY_ORDER[i + 1]];
        lerpOrbit(a.pos, b.pos, t, g.pos);
        lerp3(a.target, b.target, t, g.target);
        g.shift = [a.shift[0] + (b.shift[0] - a.shift[0]) * t, a.shift[1] + (b.shift[1] - a.shift[1]) * t];
        key = STORY_ORDER[Math.round(f)];
      }
    } else {
      const s = (st.mode === 'lab' ? LAB_POSES[st.station] : undefined) ?? STATION_POSES[st.station];
      g.pos.set(...s.pos);
      g.target.set(...s.target);
      g.shift = [...s.shift];
      key = st.station;
    }
    rigState.station = key as typeof rigState.station;

    const aspect = size.width / Math.max(1, size.height);
    fitToAspect(g, aspect);

    if (key === 'replay' && lastKey.current !== 'replay' && !first.current && !st.reducedMotion) {
      push.current = {
        t: 0,
        from: { pos: camera.position.clone(), target: lookAt.current.clone(), shift: [...shift.current] },
      };
    }
    if (key !== 'replay') push.current = null;
    lastKey.current = key;

    if (first.current || st.reducedMotion) {
      // cut
      camera.position.copy(g.pos);
      lookAt.current.copy(g.target);
      shift.current = [...g.shift];
      first.current = false;
    } else if (push.current) {
      const pu = push.current;
      pu.t = Math.min(1, pu.t + dt / 0.6);
      const k = easeInOut(pu.t);
      camera.position.lerpVectors(pu.from.pos, g.pos, k);
      lookAt.current.lerpVectors(pu.from.target, g.target, k);
      shift.current = [
        pu.from.shift[0] + (g.shift[0] - pu.from.shift[0]) * k,
        pu.from.shift[1] + (g.shift[1] - pu.from.shift[1]) * k,
      ];
    } else {
      easing.damp3(camera.position, g.pos, 0.28, dt);
      easing.damp3(lookAt.current, g.target, 0.28, dt);
      tmpB.set(shift.current[0], shift.current[1], 0);
      easing.damp3(tmpB, [g.shift[0], g.shift[1], 0], 0.28, dt);
      shift.current = [tmpB.x, tmpB.y];
    }
    camera.lookAt(lookAt.current);

    const w = size.width;
    const h = size.height;
    const sx = shift.current[0];
    const sy = shift.current[1];
    if (Math.abs(sx) > 1e-4 || Math.abs(sy) > 1e-4) camera.setViewOffset(w, h, -sx * w, sy * h, w, h);
    else if (camera.view?.enabled) camera.clearViewOffset();
  });
}

export function CameraRig() {
  useCameraRig();
  return null;
}
