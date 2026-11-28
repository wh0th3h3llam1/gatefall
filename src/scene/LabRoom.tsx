'use client';
// The machine room: towers, cams and the lever, behind the machine (revealed at the `towers` station).
// Owner: Agent A. The group faces −z, so the Lab camera looks at it from behind the machine and the machine
// stands as the backdrop. Local +x is screen-right from that camera.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import type { Group } from 'three';
import { useSceneStore } from './deps';
import { rigState } from './cameraRig';
import { Cam, camRange, camStaticParts, peakDensity, type Arm } from './Cams';
import { Lever3D, leverStaticParts } from './Lever3D';
import { TOWER_H, TowerPair, towerRimParts, type TowerData } from './Towers';
import { getMaterials, type Quality } from './materials';
import { mergeParts } from './merge';

export const LAB_ORIGIN: [number, number, number] = [0, 0, -2.6];

const EMPTY: Arm = { n: 0, conv: 0 };
const TOWER_X = 0.72;
const CAM_POS: [number, number, number][] = [
  [-1.62, 0, -0.5],
  [1.62, 0, -0.5],
];
const LEVER_POS: [number, number, number] = [2.45, 0, 0.15];

/**
 * Everything in the room that never moves, merged into one mesh per material: cam feet + lever plinth (ink),
 * cam spindles + lever quadrant (dark brass), tower rims + lever hub (brass). Saves 6 meshes (12 draws high).
 */
function LabStatic({ q }: { q: Quality }) {
  const m = getMaterials(q);
  const geos = useMemo(() => {
    const cams = CAM_POS.map(camStaticParts);
    const lever = leverStaticParts(LEVER_POS);
    return {
      ink: mergeParts([...cams.flatMap((c) => c.ink), ...lever.ink]),
      brassDark: mergeParts([...cams.flatMap((c) => c.brassDark), ...lever.brassDark]),
      brass: mergeParts([...towerRimParts([-TOWER_X, TOWER_X]), ...lever.brass]),
    };
  }, []);
  useEffect(() => () => Object.values(geos).forEach((g) => g.dispose()), [geos]);
  return (
    <>
      <mesh geometry={geos.ink} material={m.inkEnamel} castShadow receiveShadow />
      <mesh geometry={geos.brassDark} material={m.brassDark} />
      <mesh geometry={geos.brass} material={m.brass} />
    </>
  );
}
const SUNK = -(TOWER_H + 0.6);

/**
 * The room rises through the disc like a stage lift when the camera reaches `towers` (story), and is up in
 * the Lab. While sunk it is not rendered at all (no draw calls on the hero).
 */
function useLift() {
  const g = useRef<Group>(null);
  const [up, setUp] = useState(false);
  const warm = useRef(0);
  useFrame((_, dt) => {
    if (!g.current) return;
    const st = useSceneStore.getState();
    const want = st.mode === 'lab' || rigState.station === 'towers' || rigState.station === 'lever' ? 0 : SUNK;
    if (st.reducedMotion) g.current.position.y = want;
    else easing.damp(g.current.position, 'y', want, 0.16, Math.min(0.05, dt)); // ~0.5 s: up well before the camera settles
    const y = g.current.position.y;
    // Warm-up: the first frames draw the sunk room (under the disc) so its shaders and the transmission
    // target compile during the canvas fade-in, not mid-scroll when the room first rises.
    warm.current++;
    g.current.visible = y > SUNK + 0.02 || warm.current <= 3;
    const isUp = y > -0.05;
    if (isUp !== up) setUp(isUp); // labels appear once the room has landed (a threshold, not per frame)
  });
  return { g, up };
}

export function LabRoom({ q }: { q: Quality }) {
  const lab = useSceneStore((s) => s.lab);
  const control = lab?.control ?? EMPTY;
  const variant = lab?.variant ?? EMPTY;
  const shipped = lab?.shipped ?? null;
  const { range, peak } = useMemo(() => {
    const arms = [control, variant];
    const r = camRange(arms);
    return { range: r, peak: peakDensity(arms, r) };
  }, [control, variant]);
  const note = lab?.source === 'sim' ? 'simulated traffic' : undefined;
  const towers = useMemo<[TowerData, TowerData]>(
    () => [
      { variant: 'scorecard', name: 'scorecard', n: control.n, conv: control.conv, winner: shipped === 'scorecard', x: -TOWER_X },
      { variant: 'near_miss', name: 'near miss', n: variant.n, conv: variant.conv, winner: shipped === 'near_miss', x: TOWER_X },
    ],
    [control, variant, shipped],
  );
  const { g, up } = useLift();
  return (
    <group position={LAB_ORIGIN} rotation={[0, Math.PI, 0]}>
      <group ref={g} position={[0, SUNK, 0]} visible={false}>
        <TowerPair towers={towers} shipped={shipped !== null} q={q} sourceNote={note} showLabel={up} />
        <LabStatic q={q} />
        <Cam arm={control} range={range} peak={peak} position={CAM_POS[0]} q={q} />
        <Cam arm={variant} range={range} peak={peak} position={CAM_POS[1]} q={q} />
        <Lever3D position={LEVER_POS} q={q} />
      </group>
    </group>
  );
}
