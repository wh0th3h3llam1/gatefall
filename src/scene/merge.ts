// Static-geometry merging for draw-call budgets. Owner: Agent A.
// Each opaque mesh costs two draws at the high tier (the glass transmission pass renders the opaque scene
// again), so static parts that share a material are baked into one geometry.
import { BufferGeometry, Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type Part = BufferGeometry;

const m4 = new Matrix4();
const q = new Quaternion();
const e = new Euler();
const one = new Vector3(1, 1, 1);

/** Bake a transform into a copy of `geo` (non-indexed, position/normal/uv only) and dispose the source. */
export function placed(
  geo: BufferGeometry,
  pos: [number, number, number],
  rot: [number, number, number] = [0, 0, 0],
): Part {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  geo.dispose();
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  g.morphAttributes = {};
  g.clearGroups();
  m4.compose(new Vector3(...pos), q.setFromEuler(e.set(...rot)), one);
  g.applyMatrix4(m4);
  return g;
}

/** Merge already-placed parts into one geometry and dispose the parts. */
export function mergeParts(parts: Part[]): BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('mergeParts: incompatible geometries');
  return merged;
}
