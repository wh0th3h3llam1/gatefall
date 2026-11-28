'use client';
// The Ship lever. Owner: Agent A. Angle from sceneStore.leverProgress (0..1, written by B's LeverControl).
// shipping/shipped hold it down. The DOM control is B's; this is the picture of it.
import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CylinderGeometry, TorusGeometry, type Group } from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { useSceneStore } from './deps';
import { getMaterials, type Quality } from './materials';
import { placed, type Part } from './merge';

const UP_ANGLE = 0.55; // radians, tilted back
const DOWN_ANGLE = -1.15;

/** The plinth (ink), travel quadrant (dark brass) and hub (brass), for LabRoom's merged static meshes. */
export function leverStaticParts([x, y, z]: [number, number, number]): {
  ink: Part[];
  brassDark: Part[];
  brass: Part[];
} {
  return {
    ink: [placed(new RoundedBoxGeometry(0.56, 0.72, 0.46, 3, 0.04), [x, y + 0.36, z])],
    brassDark: [
      placed(new TorusGeometry(0.62, 0.012, 8, 48, UP_ANGLE - DOWN_ANGLE), [x, y + 0.74, z + 0.25], [
        0,
        0,
        DOWN_ANGLE + Math.PI / 2,
      ]),
    ],
    brass: [placed(new CylinderGeometry(0.07, 0.07, 0.08, 24), [x, y + 0.74, z + 0.25], [Math.PI / 2, 0, 0])],
  };
}

export function Lever3D({ position, q }: { position: [number, number, number]; q: Quality }) {
  const m = getMaterials(q);
  const arm = useRef<Group>(null);
  const cur = useRef(0);
  useFrame((_, dt) => {
    const st = useSceneStore.getState();
    const target = st.ship === 'shipping' || st.ship === 'shipped' ? 1 : Math.max(0, Math.min(1, st.leverProgress));
    // B's Motion spring already smooths the drag; this only removes frame steps.
    cur.current = st.reducedMotion ? target : cur.current + (target - cur.current) * Math.min(1, dt * 18);
    if (arm.current) arm.current.rotation.z = UP_ANGLE + (DOWN_ANGLE - UP_ANGLE) * cur.current;
  });
  return (
    <group position={position}>
      {/* plinth, quadrant and hub are merged into LabRoom's static meshes (leverStaticParts) */}
      <group ref={arm} position={[0, 0.74, 0.3]}>
        {/* the lever is orange: the ship moment's colour */}
        <mesh position={[0, 0.34, 0]} material={m.accentEnamel}>
          <cylinderGeometry args={[0.028, 0.034, 0.68, 16]} />
        </mesh>
        <mesh position={[0, 0.72, 0]} material={m.accentEnamel}>
          <sphereGeometry args={[0.1, 32, 20]} />
        </mesh>
      </group>
    </group>
  );
}
