'use client';
// Studio lighting. Owner: Agent A. UI_SPEC §6: a Lightformer-built environment (no HDRI download),
// one directional key that casts shadows on the high tier only, ContactShadows under the floating disc.
// M7 (dark only): the room is graphite, so the cards are brighter than in M1 to keep gunmetal and steel
// readable on #111315; one warm card gives steel its warm edge. Fog in the page colour adds depth.
// No bloom, no glow.
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import type { DirectionalLight } from 'three';
import { rigState } from './cameraRig';
import { useSceneStore } from './deps';
import type { Quality } from './materials';

/**
 * Hero lift: the story hero shows the whole machine small and far, under the headline, on #111315, so it gets
 * more key light and exposure than the close stations (the Stages pin, the Lab), which are lit for close-ups.
 * Damped with the camera move (~0.9 s); exposure and intensity are uniforms, so no shader recompiles.
 */
const KEY = 2.1;
const HERO_KEY = 3.2;
const HERO_EXPOSURE = 1.32;

/** Distance fog in the page colour: far parts sink into the ground instead of ending on a hard edge. */
export const FOG = { color: '#111315', near: 16, far: 44 } as const;

export function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1} background={false} environmentIntensity={1.35}>
      {/* the room is the page: graphite */}
      <color attach="background" args={['#111315']} />
      {/* key softbox, top-left front: the big neutral card steel and clearcoat pick up */}
      <Lightformer
        form="rect"
        intensity={5.6}
        color="#ffffff"
        position={[-5, 5, 5]}
        scale={[9, 6, 1]}
        target={[0, 1.5, 0]}
      />
      {/* ceiling: the long highlight along the rails */}
      <Lightformer
        form="rect"
        intensity={2.8}
        color="#f2f4f7"
        position={[0, 9, 0]}
        rotation-x={Math.PI / 2}
        scale={[14, 6, 1]}
      />
      {/* rim strip, right: cool, separates the silhouette from the dark page */}
      <Lightformer
        form="rect"
        intensity={4.8}
        color="#e8eef5"
        position={[7, 2.5, 1]}
        scale={[1.4, 8, 1]}
        target={[0, 1.5, 0]}
      />
      {/* warm edge card, left and low: the slight warm edge on brushed steel (not orange: no glow) */}
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#ffcfa3"
        position={[-7, 1.2, 2]}
        scale={[1.6, 5, 1]}
        target={[0, 1.2, 0]}
      />
      {/* fill card, front right, neutral and low so faces toward the camera stay readable */}
      <Lightformer
        form="rect"
        intensity={1.8}
        color="#f5f6f8"
        position={[4, 1.5, 8]}
        scale={[6, 3, 1]}
        target={[0, 1.2, 0]}
      />
      {/* back rim, for the tower edges seen from the Lab side */}
      <Lightformer
        form="rect"
        intensity={2.6}
        color="#eef1f4"
        position={[-3, 3.5, -9]}
        scale={[8, 4, 1]}
        target={[0, 1.5, 0]}
      />
      {/* floor bounce: dim, graphite */}
      <Lightformer
        form="rect"
        intensity={0.5}
        color="#9aa1a9"
        position={[0, -3, 0]}
        rotation-x={-Math.PI / 2}
        scale={[12, 12, 1]}
      />
    </Environment>
  );
}

export function KeyLight({ q }: { q: Quality }) {
  const ref = useRef<DirectionalLight>(null);
  const lift = useRef({ k: 0 });
  useFrame(({ gl }, dt) => {
    const st = useSceneStore.getState();
    const want = st.mode === 'story' && rigState.station === 'hopper' ? 1 : 0;
    if (st.reducedMotion) lift.current.k = want;
    else easing.damp(lift.current, 'k', want, 0.3, Math.min(0.1, dt));
    const k = lift.current.k;
    gl.toneMappingExposure = 1 + (HERO_EXPOSURE - 1) * k;
    if (ref.current) ref.current.intensity = KEY + (HERO_KEY - KEY) * k;
  });
  useEffect(() => {
    const l = ref.current;
    if (!l) return;
    l.target.position.set(0, 1.2, -0.6);
    l.target.updateMatrixWorld();
    const cam = l.shadow.camera;
    cam.left = -5.2;
    cam.right = 5.2;
    cam.top = 5.2;
    cam.bottom = -5.2;
    cam.near = 1;
    cam.far = 24;
    cam.updateProjectionMatrix();
  }, [q]);
  return (
    <>
      <directionalLight
        ref={ref}
        position={[-4.5, 8.5, 6]}
        intensity={KEY}
        color="#ffffff"
        castShadow={q === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <hemisphereLight args={['#eef1f4', '#111315', 0.55]} />
    </>
  );
}

/** Rendered once: the disc floats on the field, its contact shadow is the only thing under it. */
export function DiscShadow() {
  return (
    <ContactShadows
      position={[0, -0.42, 0]}
      scale={11}
      far={1.2}
      blur={2.4}
      opacity={0.6}
      resolution={512}
      color="#000000"
      frames={1}
    />
  );
}
