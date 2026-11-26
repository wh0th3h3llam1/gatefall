'use client';
// The marble machine. Owner: Agent A. Every number comes from layout.ts (via ./deps); all geometry is procedural.
// hopper → chute → Gate A → (left: yellow bin) | (right: Gate B → white | red bins), on a turntable disc.
import { useMemo, useRef } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshPhysicalMaterial,
  Object3D,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BINS, type BinId, type GateId } from '@/contracts/types';
import { BIN_POS, BIN_SIZE, DISC, GATE_POS, HOPPER, MARBLE_R, flipGate, getSnapshot, useSceneStore } from './deps';
import { COLORS, getMaterials, makeEnamel, type Quality } from './materials';
import { forkTexture, plateTexture } from './textures';
import { trackCurves, TRACK_IDS } from './trackCurves';

const UP = new Vector3(0, 1, 0);
const RAIL_R = 0.026;
const RAIL_DROP = MARBLE_R * 0.78; // rails sit under the marble centre
const RAIL_HALF = MARBLE_R * 0.72; // half gauge

// ---------------------------------------------------------------------------------------------------
// Turntable disc (r = 4.2, enamel surface) with a brass edge band.
// ---------------------------------------------------------------------------------------------------
function Turntable({ q }: { q: Quality }) {
  const m = getMaterials(q);
  return (
    <group position={[0, DISC.y, 0]}>
      <mesh position={[0, -0.08, 0]} material={m.disc} receiveShadow>
        <cylinderGeometry args={[DISC.r, DISC.r, 0.16, 128, 1]} />
      </mesh>
      <mesh position={[0, -0.17, 0]} material={m.brassDark}>
        <cylinderGeometry args={[DISC.r - 0.06, DISC.r - 0.2, 0.06, 128, 1]} />
      </mesh>
      <mesh position={[0, -0.005, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.brass}>
        <torusGeometry args={[DISC.r - 0.005, 0.018, 8, 160]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------------
// Hopper: an enamel lathe funnel with a brass rim, on a brass column.
// ---------------------------------------------------------------------------------------------------
function Hopper({ q }: { q: Quality }) {
  const m = getMaterials(q);
  const [hx, hy, hz] = HOPPER.pos;
  const lathe = useMemo(() => {
    const r = HOPPER.r;
    const outer: Vector2[] = [];
    const n = 14;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      // a soft bowl: narrow exit, flared rim
      const rad = 0.075 + (r - 0.075) * Math.pow(t, 0.62);
      outer.push(new Vector2(rad, -0.26 + t * 0.48));
    }
    const inner = outer.map((p) => new Vector2(Math.max(0.05, p.x - 0.022), p.y + 0.01)).reverse();
    return new LatheGeometry([...outer, ...inner], 64);
  }, []);
  const neckH = hy - 0.26 - HOPPER.exit[1];
  return (
    <group position={[hx, hy, hz]}>
      <mesh geometry={lathe} material={m.enamel} castShadow receiveShadow />
      <mesh position={[0, 0.225, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.brass}>
        <torusGeometry args={[HOPPER.r - 0.005, 0.028, 12, 96]} />
      </mesh>
      <mesh position={[0, -0.26 - neckH / 2, 0]} material={m.brass}>
        <cylinderGeometry args={[0.085, 0.085, Math.max(0.02, neckH), 24, 1, true]} />
      </mesh>
      {/* Column down to the disc, behind the bowl */}
      <mesh position={[0, -hy / 2 - 0.05, -0.32]} material={m.brassDark}>
        <cylinderGeometry args={[0.035, 0.05, hy - 0.1, 16]} />
      </mesh>
      <mesh position={[0, -0.12, -0.2]} rotation={[Math.PI / 2, 0, 0]} material={m.brassDark}>
        <cylinderGeometry args={[0.025, 0.025, 0.26, 12]} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------------
// Tracks: two brass rails per track (TubeGeometry along offset Catmull-Rom curves), merged into one mesh.
// Cross-ties and support posts are instanced.
// ---------------------------------------------------------------------------------------------------
/** The part of a track that is a slope. Steep ends (drops onto a gate blade or into a bin) get no rails. */
export function railSpan(c: CatmullRomCurve3): [number, number] {
  const steep = (t: number) => Math.abs(c.getTangentAt(t).y) > 0.82;
  let t0 = 0;
  let t1 = 1;
  while (t0 < 0.5 && steep(t0)) t0 += 0.005;
  while (t1 > 0.5 && steep(t1)) t1 -= 0.005;
  return [t0, t1];
}

function railCurves(c: CatmullRomCurve3) {
  const left: Vector3[] = [];
  const right: Vector3[] = [];
  const N = 48;
  const [t0, t1] = railSpan(c);
  const side = new Vector3();
  const prevSide = new Vector3(0, 0, 1);
  const down = new Vector3();
  for (let i = 0; i <= N; i++) {
    const t = t0 + ((t1 - t0) * i) / N;
    const p = c.getPointAt(t);
    const tan = c.getTangentAt(t);
    side.crossVectors(tan, UP);
    if (side.lengthSq() < 0.04) side.copy(prevSide); // near vertical: keep the last frame, never flip
    side.normalize();
    if (i > 0 && side.dot(prevSide) < 0) side.negate();
    prevSide.copy(side);
    down.crossVectors(side, tan).normalize();
    if (down.y > 0) down.negate();
    left.push(p.clone().addScaledVector(down, RAIL_DROP).addScaledVector(side, RAIL_HALF));
    right.push(p.clone().addScaledVector(down, RAIL_DROP).addScaledVector(side, -RAIL_HALF));
  }
  return [new CatmullRomCurve3(left), new CatmullRomCurve3(right)];
}

function useTrackGeometry() {
  return useMemo(() => {
    const curves = trackCurves();
    const rails: BufferGeometry[] = [];
    const ties: Matrix4[] = [];
    const posts: Matrix4[] = [];
    const o = new Object3D();
    for (const id of TRACK_IDS) {
      const c = curves[id];
      const len = c.getLength();
      for (const rc of railCurves(c))
        rails.push(new TubeGeometry(rc, Math.max(24, Math.round(len * 40)), RAIL_R, 8, false));
      // ties every ~0.22 m, skipping the ends (gate and bin mouths)
      const nT = Math.floor(len / 0.22);
      for (let i = 1; i < nT; i++) {
        const t = i / nT;
        const [s0, s1] = railSpan(c);
        if (t < s0 + 0.03 || t > s1 - 0.03) continue;
        const p = c.getPointAt(t);
        const tan = c.getTangentAt(t);
        if (Math.abs(tan.y) > 0.92) continue; // no ties on vertical drops
        const side = new Vector3().crossVectors(tan, UP).normalize();
        const down = new Vector3().crossVectors(side, tan).normalize();
        if (down.y > 0) down.negate();
        o.position.copy(p).addScaledVector(down, RAIL_DROP + RAIL_R * 0.9);
        o.quaternion.setFromUnitVectors(new Vector3(1, 0, 0), side);
        o.scale.set(1, 1, 1);
        o.updateMatrix();
        ties.push(o.matrix.clone());
      }
      // support posts from the rail bed to the disc, at 45% along each track (and 75% on long ones)
      const at = len > 1.6 ? [0.42, 0.74] : [0.5];
      for (const t of at) {
        const p = c.getPointAt(t);
        const tan = c.getTangentAt(t);
        if (Math.abs(tan.y) > 0.92) continue;
        const h = p.y - RAIL_DROP - DISC.y;
        o.position.set(p.x, DISC.y + h / 2, p.z - 0.02);
        o.quaternion.identity();
        o.scale.set(1, h, 1);
        o.updateMatrix();
        posts.push(o.matrix.clone());
      }
    }
    return { rails: mergeGeometries(rails), ties, posts };
  }, []);
}

function Tracks({ q }: { q: Quality }) {
  const m = getMaterials(q);
  const { rails, ties, posts } = useTrackGeometry();
  const tieGeo = useMemo(() => new BoxGeometry(RAIL_HALF * 2 + 0.06, 0.018, 0.04), []);
  const postGeo = useMemo(() => new CylinderGeometry(0.018, 0.022, 1, 10), []);
  const setTies = (mesh: InstancedMesh | null) => {
    if (!mesh) return;
    ties.forEach((mx, i) => mesh.setMatrixAt(i, mx));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  const setPosts = (mesh: InstancedMesh | null) => {
    if (!mesh) return;
    posts.forEach((mx, i) => mesh.setMatrixAt(i, mx));
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  };
  return (
    <group>
      <mesh geometry={rails} material={m.brass} castShadow receiveShadow />
      <instancedMesh ref={setTies} args={[tieGeo, m.brassDark, ties.length]} />
      <instancedMesh ref={setPosts} args={[postGeo, m.brassDark, posts.length]} castShadow />
    </group>
  );
}

// ---------------------------------------------------------------------------------------------------
// Gates: an enamel housing with a yellow cap behind the junction; a brass blade on a pivot.
// gateAnim 0 = left (blade tip points right, blocking the right arm), 1 = right. ±28°.
// ---------------------------------------------------------------------------------------------------
const GATE_ANGLE = (28 * Math.PI) / 180;
const housingGeo = () => new RoundedBoxGeometry(0.42, 0.34, 0.16, 3, 0.03);

function Gate({ id, q }: { id: GateId; q: Quality }) {
  const m = getMaterials(q);
  const blade = useRef<Group>(null);
  const geo = useMemo(() => housingGeo(), []);
  const [gx, gy, gz] = GATE_POS[id];
  // The housing face shows the Fork with the branch the marble will take (the gate's state, not its animation).
  const face = useRef<MeshPhysicalMaterial>(null);
  useFrame(() => {
    const s = getSnapshot();
    if (blade.current) blade.current.rotation.z = GATE_ANGLE * (1 - 2 * s.gateAnim[id]);
    const mat = face.current;
    if (!mat) return;
    const map = forkTexture(s.gates[id]);
    if (mat.map !== map) {
      mat.map = map;
      mat.needsUpdate = true;
    }
  });
  const onDown = (e: ThreeEvent<PointerEvent>) => {
    const mode = useSceneStore.getState().mode;
    if (mode !== 'play') return;
    e.stopPropagation();
    flipGate(id);
  };
  const onOver = () => {
    if (useSceneStore.getState().mode === 'play') document.body.style.cursor = 'pointer';
  };
  const onOut = () => {
    document.body.style.cursor = '';
  };
  return (
    <group position={[gx, gy, gz]}>
      {/* housing behind the rails */}
      <group position={[0, 0.2, -0.2]}>
        <mesh
          geometry={geo}
          material={m.enamel}
          castShadow
          receiveShadow
          onPointerDown={onDown}
          onPointerOver={onOver}
          onPointerOut={onOut}
        />
        <mesh position={[0, 0.19, 0]} material={m.accentEnamel}>
          <boxGeometry args={[0.44, 0.05, 0.18]} />
        </mesh>
        <mesh position={[0, -0.01, 0.081]}>
          <meshPhysicalMaterial
            ref={face}
            map={forkTexture('left')}
            roughness={0.4}
            clearcoat={1}
            clearcoatRoughness={0.15}
          />
          <planeGeometry args={[0.24, 0.24]} />
        </mesh>
      </group>
      {/* pivot pin, through the housing */}
      <mesh position={[0, 0.12, -0.04]} rotation={[Math.PI / 2, 0, 0]} material={m.brass}>
        <cylinderGeometry args={[0.03, 0.03, 0.28, 16]} />
      </mesh>
      {/* blade: hangs from the pivot */}
      <group ref={blade} position={[0, 0.12, 0]}>
        <mesh position={[0, -0.16, 0]} material={m.brass} castShadow>
          <boxGeometry args={[0.07, 0.32, 0.16]} />
        </mesh>
        <mesh position={[0, -0.34, 0]} rotation={[Math.PI / 2, 0, 0]} material={m.accentEnamel}>
          <cylinderGeometry args={[0.045, 0.045, 0.17, 20]} />
        </mesh>
      </group>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------------
// Bins: open-top enamel boxes with a patterned front plate. Wrong bin → the body flashes --signal.
// ---------------------------------------------------------------------------------------------------
function useBinGeometry() {
  return useMemo(() => {
    const [w, h, d] = BIN_SIZE;
    const t = 0.035;
    const parts: BufferGeometry[] = [];
    const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number) => {
      const g = new RoundedBoxGeometry(sx, sy, sz, 2, Math.min(0.012, sx / 3, sy / 3, sz / 3));
      g.translate(x, y, z);
      parts.push(g);
    };
    add(w, t, d, 0, t / 2, 0); // floor
    add(w, h, t, 0, h / 2, d / 2 - t / 2); // front
    add(w, h, t, 0, h / 2, -d / 2 + t / 2); // back
    add(t, h, d - 2 * t, -w / 2 + t / 2, h / 2, 0); // left
    add(t, h, d - 2 * t, w / 2 - t / 2, h / 2, 0); // right
    return mergeGeometries(parts);
  }, []);
}

const tmpColor = new Color();
const ENAMEL = new Color(COLORS.enamel);
const SIGNAL = new Color(COLORS.signal);

function Bin({ id, q, geo }: { id: BinId; q: Quality; geo: BufferGeometry }) {
  const m = getMaterials(q);
  const body = useMemo(() => makeEnamel(COLORS.enamel), []);
  const plate = useMemo(
    () => new MeshPhysicalMaterial({ map: plateTexture(id), roughness: 0.4, clearcoat: 1, clearcoatRoughness: 0.12 }),
    [id],
  );
  const [bx, by, bz] = BIN_POS[id];
  const [w, h, d] = BIN_SIZE;
  const baseY = by - h;
  useFrame(() => {
    const f = getSnapshot().flash[id] ?? 0;
    const k = Math.min(1, f / 0.25);
    body.color.copy(tmpColor.copy(ENAMEL).lerp(SIGNAL, k));
  });
  return (
    <group position={[bx, baseY, bz]}>
      <mesh geometry={geo} material={body} castShadow receiveShadow />
      <mesh position={[0, h * 0.5, d / 2 + 0.004]} material={plate}>
        <planeGeometry args={[w * 0.78, h * 0.56]} />
      </mesh>
      {/* brass lip on the mouth */}
      <mesh position={[0, h, d / 2 - 0.018]} rotation={[0, 0, Math.PI / 2]} material={m.brass}>
        <cylinderGeometry args={[0.016, 0.016, w, 10]} />
      </mesh>
    </group>
  );
}

function Bins({ q }: { q: Quality }) {
  const geo = useBinGeometry();
  return (
    <group>
      {BINS.map((b) => (
        <Bin key={b} id={b} q={q} geo={geo} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------------
export function Machine({ q }: { q: Quality }) {
  return (
    <group>
      <Turntable q={q} />
      <Hopper q={q} />
      <Tracks q={q} />
      <Gate id="A" q={q} />
      <Gate id="B" q={q} />
      <Bins q={q} />
    </group>
  );
}
