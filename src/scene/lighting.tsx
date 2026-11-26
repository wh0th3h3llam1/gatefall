'use client';
// Studio lighting. Owner: Agent A. UI_SPEC §6: a Lightformer-built environment (no HDRI download),
// one directional key that casts shadows on the high tier only, ContactShadows under the floating disc.
// No bloom, no glow, no fog.
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { useEffect, useRef } from 'react';
import type { DirectionalLight } from 'three';
import type { Quality } from './materials';

export function StudioEnvironment() {
  return (
    <Environment resolution={256} frames={1} background={false} environmentIntensity={1}>
      {/* the room is the bottle field, so reflections carry the page's green */}
      <color attach="background" args={['#0d2a1c']} />
      {/* key softbox, top-left front: the big white card brass and clearcoat pick up */}
      <Lightformer
        form="rect"
        intensity={4}
        color="#ffffff"
        position={[-5, 5, 5]}
        scale={[9, 6, 1]}
        target={[0, 1.5, 0]}
      />
      {/* ceiling: the long highlight along the rails */}
      <Lightformer
        form="rect"
        intensity={2.2}
        color="#fff6e6"
        position={[0, 9, 0]}
        rotation-x={Math.PI / 2}
        scale={[14, 6, 1]}
      />
      {/* rim strip, right */}
      <Lightformer
        form="rect"
        intensity={3}
        color="#ffffff"
        position={[7, 2.5, 1]}
        scale={[1.4, 8, 1]}
        target={[0, 1.5, 0]}
      />
      {/* fill card, front right, warm and low so brass faces toward the camera stay golden */}
      <Lightformer
        form="rect"
        intensity={1.6}
        color="#ffe9c4"
        position={[4, 1.5, 8]}
        scale={[6, 3, 1]}
        target={[0, 1.2, 0]}
      />
      {/* back rim, for the tower edges seen from the Lab side */}
      <Lightformer
        form="rect"
        intensity={2}
        color="#f3f6f4"
        position={[-3, 3.5, -9]}
        scale={[8, 4, 1]}
        target={[0, 1.5, 0]}
      />
      {/* floor bounce: warm, from the enamel disc */}
      <Lightformer
        form="rect"
        intensity={0.9}
        color="#efe7d6"
        position={[0, -3, 0]}
        rotation-x={-Math.PI / 2}
        scale={[12, 12, 1]}
      />
    </Environment>
  );
}

export function KeyLight({ q }: { q: Quality }) {
  const ref = useRef<DirectionalLight>(null);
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
        intensity={1.35}
        color="#fffaf0"
        castShadow={q === 'high'}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <hemisphereLight args={['#f4f1ea', '#0d2a1c', 0.35]} />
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
      opacity={0.35}
      resolution={512}
      color="#020c07"
      frames={1}
    />
  );
}
