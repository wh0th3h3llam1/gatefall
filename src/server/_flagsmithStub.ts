// TEMPORARY stand-in for Agent D's src/flagsmith/admin.ts + mapResults.ts (contracts §9, 05 T4).
// Same signatures C expects from D. At merge: point src/server/flagsmith.ts at '@/flagsmith/*' and delete this file.
// The mapper is written against the REAL captured shapes in tests/fixtures/*.sim.json (contract v1.2).
import 'server-only';
import type { ExperimentSummary, LabResults } from '@/contracts/api';

// ---------- admin.ts surface ----------

export interface AdminFetchOpts {
  /** Next Data Cache lifetime in seconds (GET only; only 200s are stored). Omit for no-store. */
  revalidate?: number;
  tags?: string[];
}

export interface AdminCall<T = unknown> {
  status: number;
  ms: number;
  /** Path relative to FLAGSMITH_API_URL. Contains the env key; callers must redact before returning it. */
  path: string;
  json: T | null;
  /** Raw Retry-After header, if upstream sent one. */
  retryAfter: string | null;
  /** Upstream Date header: when Flagsmith actually answered (survives a Data Cache hit). */
  date: string | null;
}

export interface CompleteBody {
  rollout_decision: 'control' | 'variant' | 'disable';
  rollout_variant?: number;
}

function apiBase(): string {
  const base = process.env.FLAGSMITH_API_URL || 'https://api.flagsmith.com/api/v1/';
  return base.endsWith('/') ? base : base + '/';
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, opts?: AdminFetchOpts): Promise<AdminCall<T>> {
  const key = process.env.FLAGSMITH_ADMIN_API_KEY;
  if (!key) throw new Error('FLAGSMITH_ADMIN_API_KEY missing');
  const started = performance.now();
  const res = await fetch(apiBase() + path, {
    method,
    headers: { Authorization: 'Api-Key ' + key, 'Content-Type': 'application/json', Accept: 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
    ...(method === 'GET' && opts?.revalidate
      ? { next: { revalidate: opts.revalidate, tags: opts.tags } }
      : { cache: 'no-store' as const }),
  });
  const text = await res.text();
  let json: T | null = null;
  if (text) {
    try {
      json = JSON.parse(text) as T;
    } catch {
      json = { detail: text.slice(0, 500) } as T;
    }
  }
  return { status: res.status, ms: Math.round(performance.now() - started), path, json, retryAfter: res.headers.get('retry-after'),
    date: res.headers.get('date'),
  };
}

const exp = (envKey: string, id: number) => `environments/${envKey}/experiments/${id}/`;

export const getExperiment = (envKey: string, id: number, opts?: AdminFetchOpts) =>
  call<FsExperiment>('GET', exp(envKey, id), undefined, opts);
export const getResults = (envKey: string, id: number, opts?: AdminFetchOpts) =>
  call<FsResultsEnvelope>('GET', exp(envKey, id) + 'results/', undefined, opts);
export const getExposures = (envKey: string, id: number, opts?: AdminFetchOpts) =>
  call<FsExposuresEnvelope>('GET', exp(envKey, id) + 'exposures/', undefined, opts);
export const refreshResults = (envKey: string, id: number) => call<unknown>('POST', exp(envKey, id) + 'results/refresh/');
export const completeExperiment = (envKey: string, id: number, body: CompleteBody) =>
  call<FsExperiment>('POST', exp(envKey, id) + 'complete/', body);

// ---------- real upstream shapes (subset we read) ----------

export interface FsExperiment {
  id: number;
  name: string;
  hypothesis: string;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  rollout_decision: 'control' | 'variant' | 'disable' | null;
  rollout_variant: number | null;
  metrics?: { metric: number; metric_name: string; aggregation: string; direction: string; expected_direction: string }[];
}
interface FsVariantStats { n: number; sum: number; sum_squares?: number }
interface FsInference { lift: number; ci_low: number; ci_high: number; chance_to_win: number }
interface FsPoint { bucket: string; new_identities: { control?: number; near_miss?: number } }
export interface FsResultsEnvelope {
  results: null | {
    as_of: string;
    is_final: boolean;
    payload: {
      metrics: { metric_id: number; variants: Record<string, FsVariantStats>; inference: { near_miss: FsInference | null } | null }[];
      srm_p_value: number | null;
      exposures_timeseries: { points: FsPoint[] } | null;
    } | null;
  };
}
export interface FsExposuresEnvelope {
  exposures: null | { as_of: string; payload: { timeseries: { points: FsPoint[] } | null } | null };
}

// ---------- mapResults.ts surface ----------

type Results = NonNullable<LabResults['results']>;
type Metric = Results['metrics'][number];
const KEYS = ['control', 'near_miss'] as const;
const AGGS = ['count', 'sum', 'mean', 'occurrence'] as const;

export function mapExperiment(e: FsExperiment): ExperimentSummary {
  return {
    id: e.id,
    name: e.name,
    hypothesis: e.hypothesis ?? '',
    status: e.status,
    startedAt: e.started_at ?? null,
    endedAt: e.ended_at ?? null,
    rolloutDecision: e.rollout_decision ?? null,
  };
}

function roleOf(aggregation: string, expected: string): Metric['role'] {
  if (expected === 'not_decrease' || expected === 'should_not_decrease') return 'guardrail';
  return aggregation === 'occurrence' ? 'primary' : 'secondary';
}

/** Returns null when Flagsmith has not computed results yet (`{results:null}` or no payload). */
export function mapResults(experiment: FsExperiment | null, raw: FsResultsEnvelope | null): LabResults['results'] {
  const r = raw?.results;
  if (!r?.payload) return null;
  const defs = new Map((experiment?.metrics ?? []).map((m) => [m.metric, m]));
  return {
    asOf: r.as_of,
    isFinal: !!r.is_final,
    srmPValue: r.payload.srm_p_value ?? null,
    metrics: (r.payload.metrics ?? []).map((m) => {
      const def = defs.get(m.metric_id);
      const agg = (AGGS as readonly string[]).includes(def?.aggregation ?? '') ? (def!.aggregation as Metric['aggregation']) : 'count';
      const inf = m.inference?.near_miss ?? null;
      return {
        metricId: m.metric_id,
        name: def?.metric_name ?? `metric ${m.metric_id}`,
        role: roleOf(agg, def?.expected_direction ?? ''),
        aggregation: agg,
        variants: KEYS.map((key) => {
          const v = m.variants?.[key] ?? { n: 0, sum: 0 };
          return { key, n: v.n, sum: v.sum, mean: v.n > 0 ? v.sum / v.n : 0 };
        }),
        inference: inf ? { lift: inf.lift, ciLow: inf.ci_low, ciHigh: inf.ci_high, chanceToWin: inf.chance_to_win } : null,
      };
    }),
    exposuresTimeseries: (r.payload.exposures_timeseries?.points ?? []).map((p) => ({
      bucket: p.bucket,
      control: p.new_identities?.control ?? 0,
      near_miss: p.new_identities?.near_miss ?? 0,
    })),
  };
}

/** Totals per arm from GET exposures/ (used only while results are null). */
export function mapExposures(raw: FsExposuresEnvelope | null): NonNullable<LabResults['exposures']> | undefined {
  const points = raw?.exposures?.payload?.timeseries?.points;
  if (!points) return undefined;
  return KEYS.map((key) => ({ key, count: points.reduce((s, p) => s + (p.new_identities?.[key] ?? 0), 0) }));
}
