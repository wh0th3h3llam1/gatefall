// Maps Flagsmith's REAL experiment responses (tests/fixtures/*.json, contracts §9 v1.2) to the
// contract shapes in src/contracts/api.ts. This is the only place that knows the upstream shape.
// Pure and dependency-free, so the server, the scripts and the tests can all run it.
import type { ExperimentSummary, LabResults } from '../contracts/api';
import type { EndScreenVariant } from '../contracts/types';

export type MappedResults = NonNullable<LabResults['results']>;
export type MappedMetric = MappedResults['metrics'][number];
type Role = MappedMetric['role'];
type Aggregation = MappedMetric['aggregation'];
type VariantKey = 'control' | 'near_miss';

const VARIANT_KEYS: readonly VariantKey[] = ['control', 'near_miss'];
const AGGREGATIONS: readonly Aggregation[] = ['count', 'sum', 'mean', 'occurrence'];
const ROLE_ORDER: Record<Role, number> = { primary: 0, secondary: 1, guardrail: 2 };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback = 0): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const numOrNull = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** `{ results: X }` (what the API returns) or bare `X` → `X`. */
function unwrap(raw: unknown, key: string): unknown {
  return isObj(raw) && key in raw ? raw[key] : raw;
}

export interface MetricInfo {
  name: string;
  aggregation: Aggregation;
  role: Role;
}

/**
 * Role from the experiment's own metric link: guardrails are the `not_*` directions; an
 * `increase`/`decrease` occurrence metric is primary; anything else is secondary.
 */
export function metricRole(aggregation: string, expectedDirection: string | null): Role {
  if (expectedDirection?.startsWith('not_')) return 'guardrail';
  return aggregation === 'occurrence' ? 'primary' : 'secondary';
}

/** metric_id → name/aggregation/role, from `GET experiments/{id}/` → `metrics[]`. */
export function metricIndex(rawExperiment: unknown): Map<number, MetricInfo> {
  const index = new Map<number, MetricInfo>();
  const exp = unwrap(rawExperiment, 'experiment');
  if (!isObj(exp)) return index;
  for (const m of arr(exp.metrics)) {
    if (!isObj(m) || typeof m.metric !== 'number') continue;
    const rawAgg = str(m.aggregation) ?? 'count';
    const aggregation = (AGGREGATIONS as readonly string[]).includes(rawAgg) ? (rawAgg as Aggregation) : 'count';
    index.set(m.metric, {
      name: str(m.metric_name) ?? `Metric ${m.metric}`,
      aggregation,
      role: metricRole(rawAgg, str(m.expected_direction)),
    });
  }
  return index;
}

function mapVariants(raw: unknown): MappedMetric['variants'] {
  const variants = isObj(raw) ? raw : {};
  return VARIANT_KEYS.map((key) => {
    const v = isObj(variants[key]) ? (variants[key] as Obj) : {};
    const n = num(v.n);
    const sum = num(v.sum);
    return { key, n, sum, mean: n > 0 ? sum / n : 0 };
  });
}

function mapInference(raw: unknown): MappedMetric['inference'] {
  const inf = isObj(raw) ? raw.near_miss : null;
  if (!isObj(inf)) return null;
  const lift = numOrNull(inf.lift);
  const ciLow = numOrNull(inf.ci_low);
  const ciHigh = numOrNull(inf.ci_high);
  const chanceToWin = numOrNull(inf.chance_to_win);
  if (lift === null || ciLow === null || ciHigh === null || chanceToWin === null) return null;
  return { lift, ciLow, ciHigh, chanceToWin };
}

function mapTimeseries(raw: unknown): MappedResults['exposuresTimeseries'] {
  const points = isObj(raw) ? arr(raw.points) : [];
  return points.filter(isObj).flatMap((p) => {
    const bucket = str(p.bucket);
    const ids = isObj(p.new_identities) ? p.new_identities : {};
    return bucket ? [{ bucket, control: num(ids.control), near_miss: num(ids.near_miss) }] : [];
  });
}

/**
 * (`GET experiments/{id}/`, `GET results/`) → `LabResults.results`. The experiment detail names each
 * metric and gives its role; it may be null (metrics then fall back to `Metric <id>`, secondary).
 * Returns null when nothing is computed yet (`{ results: null }`) or the shape is unrecognised
 * (e.g. the OpenAPI schema, which the live API does not return).
 */
export function mapResults(rawExperiment: unknown, rawResults: unknown): MappedResults | null {
  const res = unwrap(rawResults, 'results');
  if (!isObj(res) || !isObj(res.payload) || !Array.isArray(res.payload.metrics)) return null;
  const asOf = str(res.as_of);
  if (!asOf) return null;
  const index = metricIndex(rawExperiment);

  const metrics = res.payload.metrics
    .filter(isObj)
    .filter((m) => typeof m.metric_id === 'number')
    .map((m): MappedMetric => {
      const metricId = m.metric_id as number;
      const info = index.get(metricId) ?? { name: `Metric ${metricId}`, aggregation: 'count', role: 'secondary' };
      return {
        metricId,
        name: info.name,
        role: info.role,
        aggregation: info.aggregation,
        variants: mapVariants(m.variants),
        inference: mapInference(m.inference),
      };
    })
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]);

  return {
    asOf,
    isFinal: res.is_final === true,
    srmPValue: numOrNull(res.payload.srm_p_value),
    metrics,
    exposuresTimeseries: mapTimeseries(res.payload.exposures_timeseries),
  };
}

/** `GET exposures/` → per-arm totals (summed over the timeseries). undefined until computed. */
export function mapExposures(rawExposures: unknown): LabResults['exposures'] {
  const exp = unwrap(rawExposures, 'exposures');
  if (!isObj(exp) || !isObj(exp.payload)) return undefined;
  const points = mapTimeseries(exp.payload.timeseries);
  return VARIANT_KEYS.map((key) => ({ key, count: points.reduce((s, p) => s + p[key], 0) }));
}

/** `GET experiments/{id}/` (or a create/start/complete response) → `LabResults.experiment`. */
export function mapExperiment(rawExperiment: unknown): ExperimentSummary | null {
  const exp = unwrap(rawExperiment, 'experiment');
  if (!isObj(exp) || typeof exp.id !== 'number') return null;
  const decision = str(exp.rollout_decision);
  return {
    id: exp.id,
    name: str(exp.name) ?? '',
    hypothesis: str(exp.hypothesis) ?? '',
    status: str(exp.status) ?? 'unknown',
    startedAt: str(exp.started_at),
    endedAt: str(exp.ended_at),
    rolloutDecision: decision === 'control' || decision === 'variant' || decision === 'disable' ? decision : null,
  };
}

export function primaryMetric(results: MappedResults | null): MappedMetric | null {
  return results?.metrics.find((m) => m.role === 'primary') ?? null;
}

/** Flagsmith returns no winner; contracts §9: ≥ 0.95 near_miss leads, ≤ 0.05 control leads, else none. */
export const DECISIVE = 0.95;
export function leadingArm(chanceToWin: number | null | undefined): EndScreenVariant | null {
  if (typeof chanceToWin !== 'number') return null;
  if (chanceToWin >= DECISIVE) return 'near_miss';
  if (chanceToWin <= 1 - DECISIVE) return 'scorecard';
  return null;
}
