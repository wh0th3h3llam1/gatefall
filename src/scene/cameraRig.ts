'use client';
// Story camera. Owner: Agent A. UI_SPEC §6/§7.
// story: damp toward STATION poses interpolated by storyProgress (or toward sceneStore.station when the
//        How-it-works slider moved last). Lab: sceneStore.station. Play: a fixed, aspect-fitted framing.
// endscreen + replay: a 600 ms ease-in-out push to the near-miss gate.
// Station changes (the pinned How-it-works stages, the Lab focus): a ~0.9 s ease-out orbit, interruptible.
//   Camera position is damped in cylindrical coordinates around the turntable axis (radius, angle, height)
//   with a velocity-keeping critically damped spring (maath damp, smoothTime 0.3: 95 % in 0.71 s, settled by
//   ~0.95 s), so a fast run of stage changes bends the path instead of restarting it: no stalls, no jitter.
// While a pinStages() section is pinned (stageLock) the story camera follows sceneStore.station.
// Reduced motion: no flight; the camera cuts, and a 200 ms crossfade from the last frame covers the cut.
import { useEffect, useRef } from 'react';
import { isStageLocked, onStageUnlock } from '@/motion/stageLock';
import { useFrame, useThree } from '@react-three/fiber';
import { easing } from 'maath';
import { PerspectiveCamera, Vector3, type Camera, type Scene, type WebGLRenderer } from 'three';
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
  // hero: the machine behind and right of the headline (B's M7 hero: copy top-left and bottom-left)
  hopper: { pos: [6.8, 5.9, 14.4], target: [0.05, 1.6, 0], shift: [0.2, 0.02] },
  gate: { pos: [2.1, 3.0, 4.9], target: [0.0, 2.05, 0], shift: [0.24, 0] },
  split: { pos: [-2.9, 1.95, 5.6], target: [0.45, 0.95, 0], shift: [0.24, 0] },
  // M7 stage sequence (gate → split → towers → lever). B's pinned panel covers the left 5/12, so the subject
  // sits at ~0.21 right of centre. towers: 3/4 view from behind-right, both labels and the cams in frame.
  // lever: the lever large on the right with both towers and their labels beside it (the ship moment).
  towers: { pos: [1.6, 3.3, -9.4], target: [-0.15, 1.25, -2.6], shift: [0.21, 0.02] },
  lever: { pos: [-4.2, 3.0, -11.0], target: [-0.95, 1.0, -2.6], shift: [0.21, 0.02] },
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

/** smoothTime for every damped camera move (see the header). */
export const CAMERA_SMOOTH = 0.3;
const CUT_FADE_MS = 200; // --t-cut

/** Camera position in cylindrical coordinates about the turntable axis, plus look-at and view shift. */
interface Cyl {
  r: number;
  th: number;
  y: number;
  tx: number;
  ty: number;
  tz: number;
  sx: number;
  sy: number;
}
function toCyl(pos: Vector3, out: Cyl) {
  out.r = Math.hypot(pos.x, pos.z);
  out.th = Math.atan2(pos.x, pos.z);
  out.y = pos.y;
}

/**
 * Reduced-motion cut: render the outgoing frame, copy it onto a 2D canvas over the WebGL one, and fade that
 * out over 200 ms while the camera is already at the new station. Opacity only; one extra render per cut.
 */
function crossfadeCut(gl: WebGLRenderer, scene: Scene, camera: Camera) {
  const src = gl.domElement;
  const host = src.parentElement;
  if (!host || !src.width) return;
  let over = host.querySelector<HTMLCanvasElement>('canvas[data-cut]');
  if (!over) {
    over = document.createElement('canvas');
    over.dataset.cut = '';
    over.setAttribute('aria-hidden', 'true');
    Object.assign(over.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      pointerEvents: 'none',
      opacity: '0',
    });
    host.appendChild(over);
  }
  over.width = src.width;
  over.height = src.height;
  gl.render(scene, camera); // the outgoing frame, still in the drawing buffer for the copy below
  const ctx = over.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, over.width, over.height);
  ctx.drawImage(src, 0, 0);
  over.getAnimations().forEach((a) => a.cancel());
  over.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CUT_FADE_MS, easing: 'ease-out', fill: 'forwards' });
}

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

const CHANNELS = ['r', 'th', 'y', 'tx', 'ty', 'tz', 'sx', 'sy'] as const;

/** Jump the damped state to where the camera is (after a cut or a push), with zero velocity. */
function syncLive(L: Cyl, pos: Vector3, target: Vector3, sh: [number, number]) {
  toCyl(pos, L);
  L.tx = target.x;
  L.ty = target.y;
  L.tz = target.z;
  L.sx = sh[0];
  L.sy = sh[1];
  const d = (L as Cyl & { __damp?: Record<string, number> }).__damp;
  if (d) for (const k of Object.keys(d)) d[k] = 0;
}

export function useCameraRig() {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const live = useRef<Cyl>({ r: 0, th: 0, y: 0, tx: 0, ty: 0, tz: 0, sx: 0, sy: 0 });
  const goalCyl = useRef<Cyl>({ r: 0, th: 0, y: 0, tx: 0, ty: 0, tz: 0, sx: 0, sy: 0 });
  const lookAt = useRef(new Vector3(...PLAY_POSE.target));
  const shift = useRef<[number, number]>([0, 0]);
  const driver = useRef<'progress' | 'station'>('progress');
  const first = useRef(true);
  const lastKey = useRef<string>('');
  const push = useRef<{ t: number; from: Live } | null>(null);
  const goal = useRef<Live>({ pos: new Vector3(), target: new Vector3(), shift: [0, 0] });
  const cutKey = useRef('');

  useEffect(() => {
    const offStore = useSceneStore.subscribe((s, p) => {
      if (s.station !== p.station) driver.current = 'station';
      if (s.storyProgress !== p.storyProgress && !isStageLocked()) driver.current = 'progress';
    });
    // a pinned stages section released: the scroll scrub drives again (even if its value did not change)
    const offUnlock = onStageUnlock(() => (driver.current = 'progress'));
    return () => {
      offStore();
      offUnlock();
    };
  }, []);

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
    } else if (st.mode === 'story' && driver.current === 'progress' && !isStageLocked()) {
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

    const L = live.current;
    if (first.current || st.reducedMotion) {
      // cut (a crossfade covers it under reduced motion when the station actually changes)
      const changed = !first.current && key !== cutKey.current;
      if (changed) crossfadeCut(gl, scene, camera);
      cutKey.current = key;
      camera.position.copy(g.pos);
      lookAt.current.copy(g.target);
      shift.current = [...g.shift];
      first.current = false;
      syncLive(L, camera.position, lookAt.current, shift.current);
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
      syncLive(L, camera.position, lookAt.current, shift.current);
    } else {
      // damped orbit: every channel keeps its velocity, so a new goal mid-move bends the path smoothly
      const G = goalCyl.current;
      toCyl(g.pos, G);
      let dth = G.th - L.th;
      dth -= Math.round(dth / (Math.PI * 2)) * Math.PI * 2; // the short way round
      G.th = L.th + dth;
      G.tx = g.target.x;
      G.ty = g.target.y;
      G.tz = g.target.z;
      G.sx = g.shift[0];
      G.sy = g.shift[1];
      for (const k of CHANNELS) easing.damp(L, k, G[k], CAMERA_SMOOTH, dt);
      camera.position.set(Math.sin(L.th) * L.r, L.y, Math.cos(L.th) * L.r);
      lookAt.current.set(L.tx, L.ty, L.tz);
      shift.current = [L.sx, L.sy];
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
