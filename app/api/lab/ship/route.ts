// POST /api/lab/ship?source= { decision, confirm: 'SHIP' } → ShipResult (contracts §9, 04 T4).
// Completes the Flagsmith experiment. Requires same origin + operator cookie + typed confirmation.
import { revalidateTag } from 'next/cache';
import { DataSourceSchema, ShipRequestSchema, ShipResultSchema, type ShipResult } from '@/contracts/api';
import type { DataSource } from '@/contracts/types';
import { resultsTag } from '@/server/cache';
import { sourceConfig } from '@/server/env';
import { redactPath, upstreamMessage } from '@/server/errors';
import { completeExperiment, getExperiment, mapExperiment, type CompleteBody, type FsExperiment } from '@/server/flagsmith';
import { isSameOrigin, json, readJson } from '@/server/http';
import { readOperatorCookie, verifyOperator } from '@/server/operator';

const inFlight = new Set<DataSource>(); // a double-click must not send two completes

type Fail = NonNullable<ShipResult['error']>;

function reply(status: number, r: Partial<ShipResult> & { ok: boolean }, path = '', requestBody: Record<string, unknown> = {}) {
  const body: ShipResult = {
    upstream: { method: 'POST', path, status: 0, requestBody, responseBody: null },
    experiment: null,
    ...r,
  };
  return json(ShipResultSchema.parse(body), status);
}
const fail = (status: number, code: Fail['code'], message: string, path?: string, requestBody?: Record<string, unknown>) =>
  reply(status, { ok: false, error: { code, message } }, path, requestBody);

const isExperiment = (j: unknown): j is FsExperiment => !!j && typeof j === 'object' && 'id' in j && 'status' in j;
const is2xx = (s: number) => s >= 200 && s < 300;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return fail(403, 'NOT_OPERATOR', 'Cross-origin request rejected.');
  if (!verifyOperator(readOperatorCookie(req))) return fail(401, 'NOT_OPERATOR', 'Operator passcode required.');

  const source = DataSourceSchema.safeParse(new URL(req.url).searchParams.get('source'));
  const ship = ShipRequestSchema.safeParse(await readJson(req));
  if (!source.success || !ship.success) {
    return fail(400, 'CONFIG', 'Expected ?source=real|sim and body { "decision": "variant"|"control", "confirm": "SHIP" }.');
  }
  const cfg = sourceConfig(source.data);
  if (!cfg) return fail(503, 'CONFIG', `Source "${source.data}" is not configured on this deployment.`);

  const { decision } = ship.data;
  if (decision === 'variant' && cfg.variantOptionId === null) return fail(503, 'CONFIG', 'Variant option id is not configured.');
  const completeBody: CompleteBody =
    decision === 'variant' ? { rollout_decision: 'variant', rollout_variant: cfg.variantOptionId! } : { rollout_decision: 'control' };
  const requestBody = { ...completeBody } as Record<string, unknown>;
  const path = redactPath(`environments/${cfg.envKey}/experiments/${cfg.experimentId}/complete/`);

  if (inFlight.has(source.data)) return fail(409, 'ALREADY_COMPLETED', 'A ship is already in progress.', path, requestBody);
  inFlight.add(source.data);
  try {
    // 1. Fresh (uncached) read: refuse if the experiment is already completed.
    const current = await getExperiment(cfg.envKey, cfg.experimentId).catch(() => null);
    if (!current || !is2xx(current.status) || !isExperiment(current.json)) {
      const msg = current ? upstreamMessage(current.status, current.json) : 'Could not reach Flagsmith.';
      return fail(502, 'UPSTREAM', msg, path, requestBody);
    }
    if (current.json.ended_at || current.json.rollout_decision) {
      return reply(
        409,
        {
          ok: false,
          experiment: mapExperiment(current.json),
          error: { code: 'ALREADY_COMPLETED', message: `Experiment already completed (${current.json.rollout_decision ?? 'ended'}).` },
        },
        path,
        requestBody,
      );
    }

    // 2. Complete it.
    const done = await completeExperiment(cfg.envKey, cfg.experimentId, completeBody).catch(() => null);
    if (!done) return fail(502, 'UPSTREAM', 'Flagsmith did not answer the complete call.', path, requestBody);
    console.log(`[ship] source=${source.data} decision=${decision} status=${done.status} ms=${done.ms}`);
    revalidateTag(resultsTag(source.data), { expire: 0 });

    const upstream = { method: 'POST' as const, path: redactPath(done.path), status: done.status, requestBody, responseBody: done.json };
    if (is2xx(done.status)) {
      let experiment = isExperiment(done.json) ? mapExperiment(done.json) : null;
      if (!experiment) {
        const after = await getExperiment(cfg.envKey, cfg.experimentId).catch(() => null);
        experiment = after && isExperiment(after.json) ? mapExperiment(after.json) : null;
      }
      return reply(200, { ok: true, upstream, experiment });
    }
    const already = done.status === 409 || (done.status === 400 && /complet|ended|not running/i.test(JSON.stringify(done.json ?? '')));
    return reply(already ? 409 : 502, {
      ok: false,
      upstream,
      error: { code: already ? 'ALREADY_COMPLETED' : 'UPSTREAM', message: upstreamMessage(done.status, done.json) },
    });
  } finally {
    inFlight.delete(source.data);
  }
}
