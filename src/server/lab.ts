import 'server-only';
import type { LabResultsResponse as LabResults, LabSource } from '@/contracts/api';
import { RESULTS_REVALIDATE_S, resultsTag } from './cache';
import { sourceConfig } from './env';
import { codeForStatus, redactPath, upstreamMessage } from './errors';
import { getExperiment, getExposures, getResults, mapExperiment, mapExposures, mapResults, refreshResults, type AdminCall } from './flagsmith';

// M7 'dev' source (Run the demo): read only. Results only recompute after a refresh, so the dev source
// asks Flagsmith for one at most every 5 minutes (its own limit), fire and forget. No complete, ever.
const DEV_REFRESH_MS = 5 * 60_000;
let devRefreshAt = 0;
function maybeRefreshDev(envKey: string, experimentId: number) {
  if (Date.now() - devRefreshAt < DEV_REFRESH_MS) return;
  devRefreshAt = Date.now();
  refreshResults(envKey, experimentId).catch(() => {});
}
const tagFor = (source: LabSource) => (source === 'dev' ? 'results-dev' : resultsTag(source));

const ok = (c: AdminCall) => c.status >= 200 && c.status < 300;
const upstreamOf = (c: AdminCall) => ({ method: 'GET' as const, path: redactPath(c.path), status: c.status, ms: c.ms });
const isoFrom = (date: string | null) => {
  const t = date ? Date.parse(date) : NaN;
  return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
};

/**
 * Builds the LabResults envelope for one source (contracts §9).
 * Upstream GETs go through the Next Data Cache for 60 s under tag `results-<source>`; only 200s are stored.
 * Returns the HTTP status to use: 502 only when the experiment call itself fails.
 */
export async function loadLabResults(source: LabSource): Promise<{ status: number; body: LabResults }> {
  const cfg = sourceConfig(source);
  if (!cfg) {
    return {
      status: 200,
      body: {
        source,
        fetchedAt: new Date().toISOString(),
        upstream: { method: 'GET', path: '', status: 0, ms: 0 },
        experiment: null,
        results: null,
        raw: { experiment: null, results: null },
        error: { code: 'CONFIG', message: `Source "${source}" is not configured on this deployment.` },
      },
    };
  }

  if (source === 'dev') maybeRefreshDev(cfg.envKey, cfg.experimentId);
  const opts = { revalidate: RESULTS_REVALIDATE_S, tags: [tagFor(source)] };
  const [e, r] = await Promise.allSettled([
    getExperiment(cfg.envKey, cfg.experimentId, opts),
    getResults(cfg.envKey, cfg.experimentId, opts),
  ]);

  if (e.status === 'rejected' || !ok(e.value)) {
    const call = e.status === 'fulfilled' ? e.value : null;
    return {
      status: 502,
      body: {
        source,
        fetchedAt: new Date().toISOString(),
        upstream: call
          ? upstreamOf(call)
          : { method: 'GET', path: redactPath(`environments/x/experiments/${cfg.experimentId}/`), status: 0, ms: 0 },
        experiment: null,
        results: null,
        raw: { experiment: call?.json ?? null, results: r.status === 'fulfilled' ? r.value.json : null },
        error: call
          ? { code: codeForStatus(call.status), message: upstreamMessage(call.status, call.json) }
          : { code: 'UPSTREAM', message: 'Could not reach Flagsmith (network error or timeout).' },
      },
    };
  }

  const expCall = e.value;
  const experiment = mapExperiment(expCall.json!);
  const base = { source, experiment, raw: { experiment: expCall.json, results: null as unknown } };

  if (r.status === 'rejected' || !ok(r.value)) {
    const call = r.status === 'fulfilled' ? r.value : null;
    return {
      status: 200,
      body: {
        ...base,
        fetchedAt: isoFrom(expCall.date),
        upstream: call ? upstreamOf(call) : { ...upstreamOf(expCall), path: redactPath(expCall.path + 'results/'), status: 0 },
        results: null,
        raw: { ...base.raw, results: call?.json ?? null },
        error: call
          ? { code: codeForStatus(call.status), message: upstreamMessage(call.status, call.json) }
          : { code: 'UPSTREAM', message: 'Could not reach Flagsmith results (network error or timeout).' },
      },
    };
  }

  const resCall = r.value;
  const results = mapResults(expCall.json, resCall.json);
  const body: LabResults = {
    ...base,
    fetchedAt: isoFrom(resCall.date),
    upstream: upstreamOf(resCall),
    results,
    raw: { experiment: expCall.json, results: resCall.json },
  };

  if (!results) {
    body.error = { code: 'NOT_COMPUTED', message: 'Flagsmith has not computed results for this experiment yet.' };
    const x = await getExposures(cfg.envKey, cfg.experimentId, opts).catch(() => null);
    if (x && ok(x)) {
      body.exposures = mapExposures(x.json);
      body.raw.exposures = x.json;
    }
  }
  return { status: 200, body };
}
