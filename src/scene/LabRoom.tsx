'use client';
// The machine room: towers, cams and the lever, behind the machine (revealed at the `towers` station).
// Owner: Agent A. The group faces −z, so the Lab camera looks at it from behind the machine and the machine
// stands as the backdrop. Local +x is screen-right from that camera.
import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { easing } from 'maath';
import type { Group } from 'three';
import { useSceneStore } from './deps';
import { rigState } from './cameraRig';
import { Cam, camRange, peakDensity, type Arm } from './Cams';
import { Lever3D } from './Lever3D';
import { TOWER_H, Tower } from './Towers';
import type { Quality } from './materials';

export const LAB_ORIGIN: [number, number, number] = [0, 0, -2.6];

const EMPTY: Arm = { n: 0, conv: 0 };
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
    else easing.damp(g.current.position, 'y', want, 0.32, Math.min(0.05, dt));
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
  const { g, up } = useLift();
  return (
    <group position={LAB_ORIGIN} rotation={[0, Math.PI, 0]}>
      <group ref={g} position={[0, SUNK, 0]} visible={false}>
        <Tower
          variant="scorecard"
          name="scorecard"
          n={control.n}
          conv={control.conv}
          shipped={shipped !== null}
          winner={shipped === 'scorecard'}
          position={[-0.72, 0, 0]}
          q={q}
          sourceNote={note}
          showLabel={up}
        />
        <Tower
          variant="near_miss"
          name="near miss"
          n={variant.n}
          conv={variant.conv}
          shipped={shipped !== null}
          winner={shipped === 'near_miss'}
          position={[0.72, 0, 0]}
          q={q}
          sourceNote={note}
          showLabel={up}
        />
        <Cam arm={control} range={range} peak={peak} position={[-1.62, 0, -0.5]} q={q} />
        <Cam arm={variant} range={range} peak={peak} position={[1.62, 0, -0.5]} q={q} />
        <Lever3D position={[2.45, 0, 0.15]} q={q} />
      </group>
    </group>
  );
}
