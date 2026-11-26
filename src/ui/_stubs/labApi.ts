// STUB responses for Agent C's API, built from the REAL Flagsmith responses saved in
// tests/fixtures/*.sim.json (simulation env, experiment 544). Used only in development and only
// while a route answers 404 (not merged yet). The UI labels every stubbed figure.
// The real mapping lives in src/flagsmith/mapResults.ts (D); this is a minimal copy for the stub.
import type { LabResults, PublicConfig, ShipResult } from '../../contracts/api';
import type { DataSource } from '../../contracts/types';
import { HYPOTHESIS } from '../../flagsmith/names';
import experimentRaw from '../../../tests/fixtures/experiment.sim.json';
import exposuresRaw from '../../../tests/fixtures/exposures.sim.json';
import resultsRaw from '../../../tests/fixtures/results.sim.json';

type Role = 'primary' | 'secondary' | 'guardrail';
type Agg = 'count' | 'sum' | 'mean' | 'occurrence';

export function stubConfig(): PublicConfig {
  return {
    envLabel: 'development',
    sources: ['real', 'sim'],
    operatorEnabled: true,
    flag: { name: 'end_screen', control: 'scorecard', variant: 'near_miss' },
    metrics: { primary: 'replay' },
    hypothesis: HYPOTHESIS,
  };
}

function experimentSummary(shipped: 'control' | 'variant' | null = null): NonNullable<LabResults['experiment']> {
  const e = experimentRaw;
  return {
    id: e.id,
    name: e.name,
    hypothesis: e.hypothesis,
    status: shipped ? 'completed' : e.status,
    startedAt: e.started_at,
    endedAt: shipped ? new Date().toISOString() : e.ended_at,
    rolloutDecision: shipped ?? (e.rollout_decision as 'control' | 'variant' | 'disable' | null),
  };
}

let stubShipped: 'control' | 'variant' | null = null;

export function stubResults(source: DataSource): LabResults {
  const fetchedAt = new Date().toISOString();
  if (source === 'real') {
    // production experiment 545 is a draft until the prod deploy: no results, no exposures
    return {
      source,
      fetchedAt,
      upstream: { method: 'GET', path: '/api/v1/environments/***/experiments/545/results/', status: 200, ms: 0 },
      experiment: { id: 545, name: experimentRaw.name, hypothesis: HYPOTHESIS, status: 'draft', startedAt: null, endedAt: null, rolloutDecision: null },
      results: null,
      exposures: [
        { key: 'control', count: 0 },
        { key: 'near_miss', count: 0 },
      ],
      raw: { experiment: null, results: { results: null }, exposures: null },
    };
  }
  const r = resultsRaw.results;
  const byId = new Map(experimentRaw.metrics.map((m) => [m.metric, m]));
  const metrics = r.payload.metrics.map((m) => {
    const meta = byId.get(m.metric_id);
    const agg = (meta?.aggregation ?? 'count') as Agg;
    const role: Role =
      meta?.expected_direction === 'not_decrease' ? 'guardrail' : agg === 'occurrence' ? 'primary' : 'secondary';
    const v = m.variants;
    const inf = m.inference?.near_miss ?? null;
    return {
      metricId: m.metric_id,
      name: meta?.metric_name ?? `Metric ${m.metric_id}`,
      role,
      aggregation: agg,
      variants: (['control', 'near_miss'] as const).map((key) => ({
        key,
        n: v[key].n,
        sum: v[key].sum,
        mean: v[key].n ? v[key].sum / v[key].n : 0,
      })),
      inference: inf ? { lift: inf.lift, ciLow: inf.ci_low, ciHigh: inf.ci_high, chanceToWin: inf.chance_to_win } : null,
    };
  });
  return {
    source,
    fetchedAt,
    upstream: { method: 'GET', path: `/api/v1/environments/***/experiments/${experimentRaw.id}/results/`, status: 200, ms: 0 },
    experiment: experimentSummary(stubShipped),
    results: {
      asOf: r.as_of,
      isFinal: r.is_final,
      srmPValue: r.payload.srm_p_value,
      metrics,
      exposuresTimeseries: r.payload.exposures_timeseries.points.map((p) => ({
        bucket: p.bucket,
        control: p.new_identities.control,
        near_miss: p.new_identities.near_miss,
      })),
    },
    raw: { experiment: experimentRaw, results: resultsRaw, exposures: exposuresRaw },
  };
}

export function stubShip(decision: 'control' | 'variant'): ShipResult {
  const requestBody: Record<string, unknown> = { rollout_decision: decision };
  if (decision === 'variant') requestBody.rollout_variant = 37020;
  if (stubShipped) {
    return {
      ok: false,
      upstream: { method: 'POST', path: `/api/v1/environments/***/experiments/${experimentRaw.id}/complete/`, status: 400, requestBody, responseBody: { detail: 'stub: already completed' } },
      experiment: experimentSummary(stubShipped),
      error: { code: 'ALREADY_COMPLETED', message: 'This experiment is already completed.' },
    };
  }
  stubShipped = decision;
  return {
    ok: true,
    upstream: {
      method: 'POST',
      path: `/api/v1/environments/***/experiments/${experimentRaw.id}/complete/`,
      status: 200,
      requestBody,
      responseBody: { stub: true, note: 'No request was sent. The real route is Agent C’s /api/lab/ship.' },
    },
    experiment: experimentSummary(decision),
  };
}
