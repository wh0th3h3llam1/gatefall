import type { LabResults } from '../../contracts/api';
import type { EndScreenVariant, LabSceneData } from '../../contracts/types';
import { leaderFrom } from '../api';
import { armCounts, primaryOf } from './meaning';

/** What the towers render (sceneStore.lab), derived from one results response. */
export function toSceneLab(r: LabResults): LabSceneData {
  const m = primaryOf(r);
  const n = armCounts(r);
  const conv = (k: 'control' | 'near_miss') => m?.variants.find((v) => v.key === k)?.sum ?? 0;
  const p = m?.inference?.chanceToWin ?? null;
  const decision = r.experiment?.rolloutDecision ?? null;
  const shipped: EndScreenVariant | null = decision === 'variant' ? 'near_miss' : decision === 'control' ? 'scorecard' : null;
  return {
    source: r.source,
    control: { n: n.control, conv: conv('control') },
    variant: { n: n.near_miss, conv: conv('near_miss') },
    chanceToWin: p === null ? null : { control: 1 - p, near_miss: p },
    winner: leaderFrom(p),
    shipped,
  };
}
