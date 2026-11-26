// Track curves built from layout.ts polylines. Owner: Agent A.
// The rails are drawn along these curves and the stub engine moves marbles along them, so a marble always
// sits on its rails. Contract request (PROGRESS.md): B's engine samples the same curve type
// (THREE.CatmullRomCurve3, 'centripetal', getPointAt by arc length) or exports its own sampler.
import { CatmullRomCurve3, Vector3 } from 'three';
import { TRACKS, type TrackId } from './deps';

export const TRACK_IDS = Object.keys(TRACKS) as TrackId[];

let cache: Record<TrackId, CatmullRomCurve3> | null = null;

export function trackCurves(): Record<TrackId, CatmullRomCurve3> {
  if (cache) return cache;
  const out = {} as Record<TrackId, CatmullRomCurve3>;
  for (const id of TRACK_IDS) {
    const pts = TRACKS[id].map(([x, y, z]) => new Vector3(x, y, z));
    const c = new CatmullRomCurve3(pts, false, 'centripetal');
    c.arcLengthDivisions = 400;
    out[id] = c;
  }
  cache = out;
  return out;
}
