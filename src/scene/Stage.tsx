'use client';
// <Stage/>: the R3F world. Owner: Agent A. Load it with next/dynamic { ssr: false } (StageOrPoster does).
// The canvas is transparent: the DOM ground (bottle field, giant Fork) shows through.
// Props: `mode` picks the content set (play/endscreen leave out the Lab room); the camera follows
// sceneStore.mode. `covered` (B: true when an opaque section covers the fixed canvas) pauses rendering.
import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { NeutralToneMapping, type Group } from 'three';
import type { SceneMode } from '@/contracts/types';
import { useReducedMotion } from '@/motion/useReducedMotion';
import { isStageLocked } from '@/motion/stageLock';
import { startAttract, useSceneStore } from './deps';
import { CameraRig, PLAY_POSE, STATION_POSES, rigState } from './cameraRig';
import { LabRoom } from './LabRoom';
import { DiscShadow, FOG, KeyLight, StudioEnvironment } from './lighting';
import { Machine } from './Machine';
import { Marbles } from './Marbles';
import { DPR, forcedTier, initialQuality, setQuality } from './quality';
import { ReplayScene } from './ReplayScene';

export interface StageProps {
  mode?: SceneMode;
  covered?: boolean;
  className?: string;
}

// ---------------------------------------------------------------------------------------------------
// Pointer yaw: the turntable leans ±4° toward the pointer (story, fine pointer, motion allowed).
// Spring stiffness 60, damping 14.
// ---------------------------------------------------------------------------------------------------
const YAW = (4 * Math.PI) / 180;
function Turntable({ children }: { children: React.ReactNode }) {
  const g = useRef<Group>(null);
  const target = useRef(0);
  const vel = useRef(0);
  useEffect(() => {
    const fine = window.matchMedia('(hover: hover) and (pointer: fine)');
    const onMove = (e: PointerEvent) => {
      if (!fine.matches) return;
      target.current = (e.clientX / window.innerWidth) * 2 - 1;
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, []);
  useFrame((_, dtRaw) => {
    if (!g.current) return;
    const st = useSceneStore.getState();
    const want = st.mode === 'story' && !st.reducedMotion ? target.current * YAW : 0;
    const dt = Math.min(0.05, dtRaw);
    const x = g.current.rotation.y;
    const a = 60 * (want - x) - 14 * vel.current;
    vel.current += a * dt;
    g.current.rotation.y = x + vel.current * dt;
  });
  return <group ref={g}>{children}</group>;
}

// ---------------------------------------------------------------------------------------------------
// Attract mode (story): B's engine keeps marbles flowing with its auto-player.
// ---------------------------------------------------------------------------------------------------
function Attract() {
  useEffect(() => {
    const check = (s: { mode: SceneMode; attract: boolean; reducedMotion: boolean }) => {
      // reduced motion: attract pauses on a still frame (no new start)
      if (s.mode === 'story' && s.attract && !s.reducedMotion) startAttract();
    };
    check(useSceneStore.getState());
    return useSceneStore.subscribe(check);
  }, []);
  return null;
}

// ---------------------------------------------------------------------------------------------------
// window.__gf.scene = { station, quality, drawCalls, drawCallsMax, … } in dev, or with `?perf` in any build
// (read-only numbers for perf traces). The fade-in once the first frame is up.
// ---------------------------------------------------------------------------------------------------
// Lead (A+B merge): B's Providers owns window.__gf as a dev-only getter and merges __gfSceneStats into
// __gf.scene. Without that getter (a `?perf` production build) Stage publishes { scene } itself.
type GfWindow = Omit<Window, '__gf'> & { __gf?: unknown; __gfR3F?: unknown; __gfSceneStats?: Record<string, unknown>; __gfDrawCalls?: number };
const perfReadout = () =>
  process.env.NODE_ENV === 'development' || new URLSearchParams(window.location.search).has('perf');
function Telemetry({ onReady }: { onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const frames = useRef(0);
  const last = useRef(0);
  const maxCalls = useRef(0);
  const readout = useRef(false);
  useEffect(() => {
    readout.current = perfReadout();
  }, []);
  useEffect(() => {
    if (process.env.NODE_ENV !== 'development') return;
    // Dev-only QA hook: render frames synchronously (a hidden tab runs no rAF) and time them.
    const w = window as unknown as GfWindow;
    w.__gfR3F = {
      advance: (ms: number) => get().advance(ms / 1000, true),
      camera: () => get().camera.position.toArray(),
      state: () => get(),
      poses: STATION_POSES, // dev: live pose tuning
      stageLocked: isStageLocked,
      store: () => useSceneStore.getState(),
      bench: (n = 300, stepMs = 1000 / 60) => {
        const times: number[] = [];
        let t = performance.now();
        const px = new Uint8Array(4);
        const ctx = gl.getContext();
        for (let i = 0; i < n; i++) {
          const a = performance.now();
          t += stepMs;
          get().advance(t / 1000, true);
          ctx.readPixels(0, 0, 1, 1, ctx.RGBA, ctx.UNSIGNED_BYTE, px); // wait for the GPU
          times.push(performance.now() - a);
        }
        times.sort((x, y) => x - y);
        const q = (f: number) => +times[Math.min(n - 1, Math.floor(n * f))].toFixed(2);
        return {
          n,
          p50: q(0.5),
          p95: q(0.95),
          p99: q(0.99),
          max: q(1),
          over16: times.filter((x) => x > 16.7).length,
          over50: times.filter((x) => x > 50).length,
          calls: gl.info.render.calls,
        };
      },
    };
  }, [gl, get]);
  useFrame((state) => {
    frames.current++;
    if (frames.current === 3) onReady();
    if (!readout.current) return;
    maxCalls.current = Math.max(maxCalls.current, gl.info.render.calls);
    if (state.clock.elapsedTime - last.current < 0.5) return;
    last.current = state.clock.elapsedTime;
    const w = window as unknown as GfWindow;
    const stats = {
      station: rigState.station,
      quality: useSceneStore.getState().quality,
      drawCalls: gl.info.render.calls,
      drawCallsMax: maxCalls.current,
      resetMax: () => (maxCalls.current = 0),
      triangles: gl.info.render.triangles,
      textures: gl.info.memory.textures,
      geometries: gl.info.memory.geometries,
    };
    w.__gfSceneStats = stats;
    w.__gfDrawCalls = stats.drawCalls;
    if (!Object.getOwnPropertyDescriptor(window, '__gf')?.get) w.__gf = { scene: stats };
  });
  return null;
}

export function Stage({ mode, covered = false, className }: StageProps) {
  useReducedMotion();
  const quality = useSceneStore((s) => s.quality);
  const wrap = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setQuality(initialQuality());
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const storeMode = useSceneStore((s) => s.mode);
  const content = mode ?? storeMode;
  const showLab = content === 'story' || content === 'lab';
  const frameloop = hidden || covered ? 'demand' : 'always';
  const high = quality === 'high';

  return (
    <div
      ref={wrap}
      data-testid="stage"
      data-quality={quality}
      className={className}
      style={{ position: 'absolute', inset: 0 }}
    >
      <Canvas
        frameloop={frameloop}
        dpr={DPR[quality]}
        shadows={high ? 'percentage' : false}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping }}
        camera={{ fov: 32, near: 0.1, far: 80, position: PLAY_POSE.pos }}
        onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
        aria-hidden="true"
      >
        <PerformanceMonitor
          onDecline={() => !forcedTier() && setQuality('low')}
          flipflops={3}
          onFallback={() => !forcedTier() && setQuality('low')}
        />
        <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />
        <Suspense fallback={null}>
          <StudioEnvironment />
          <KeyLight q={quality} />
          <Turntable>
            <Machine q={quality} />
            <Marbles castShadow={high} />
            {showLab ? <LabRoom q={quality} /> : null}
          </Turntable>
          <ReplayScene />
          <DiscShadow />
        </Suspense>
        <CameraRig />
        <Attract />
        <Telemetry onReady={() => wrap.current?.setAttribute('data-ready', 'true')} />
      </Canvas>
    </div>
  );
}

export default Stage;
