'use client';
// End-screen near-miss replay (near_miss arm only). Owner: Agent A.
// When sceneStore.replay is set in endscreen mode: ask B's engine to replay the trace at 0.35×, the camera
// pushes to the gate (cameraRig), a yellow bead trail follows the replayed marble. Loop ×2, then hold.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { InstancedMesh, Matrix4, MeshPhysicalMaterial, Quaternion, SphereGeometry, Vector3 } from 'three';
import { MARBLE_R, endReplay, getSnapshot, holdReplay, isReplayHeld, requestReplay, useSceneStore } from './deps';
import { COLORS } from './materials';

const BEADS = 28;
const SPEED = 0.35;
const LOOPS = 2;
const m4 = new Matrix4();
const q = new Quaternion();
const p = new Vector3();
const sc = new Vector3();

export function ReplayScene() {
  const mesh = useRef<InstancedMesh>(null);
  const geo = useMemo(() => new SphereGeometry(MARBLE_R * 0.42, 12, 8), []);
  const mat = useMemo(() => new MeshPhysicalMaterial({ color: COLORS.accent, roughness: 0.35, clearcoat: 1 }), []);
  const trail = useRef<Float32Array>(new Float32Array(BEADS * 3));
  const filled = useRef(0);
  const lastSample = useRef(0);
  const clock = useRef(0);
  const active = useRef(false);
  const replay = useSceneStore((s) => (s.mode === 'endscreen' ? s.replay : null));

  useEffect(() => {
    if (!replay) return;
    active.current = true;
    filled.current = 0;
    let loops = 0;
    let timer = 0;
    const run = () => {
      filled.current = 0;
      const engineSeconds = requestReplay(replay, SPEED);
      loops++;
      const ms = (engineSeconds / SPEED) * 1000;
      timer = window.setTimeout(() => {
        if (loops < LOOPS) run();
        else holdReplay(); // hold the last frame
      }, ms);
    };
    run();
    return () => {
      window.clearTimeout(timer);
      active.current = false;
      endReplay();
    };
  }, [replay]);

  useFrame((_, dt) => {
    const el = mesh.current;
    if (!el) return;
    clock.current += dt;
    if (!active.current) {
      el.count = 0;
      return;
    }
    const s = getSnapshot();
    if (s.count > 0 && clock.current - lastSample.current > 0.045 && !isReplayHeld()) {
      lastSample.current = clock.current;
      const t = trail.current;
      t.copyWithin(3, 0, (BEADS - 1) * 3);
      t[0] = s.pos[0];
      t[1] = s.pos[1];
      t[2] = s.pos[2];
      filled.current = Math.min(BEADS, filled.current + 1);
    }
    // bead 0 sits under the marble itself, so skip it
    let n = 0;
    for (let i = 2; i < filled.current; i++) {
      const k = 1 - i / BEADS;
      p.set(trail.current[i * 3], trail.current[i * 3 + 1], trail.current[i * 3 + 2]);
      sc.setScalar(0.35 + 0.65 * k);
      m4.compose(p, q, sc);
      el.setMatrixAt(n++, m4);
    }
    el.count = n;
    el.instanceMatrix.needsUpdate = true;
  });

  return <instancedMesh ref={mesh} args={[geo, mat, BEADS]} frustumCulled={false} />;
}
