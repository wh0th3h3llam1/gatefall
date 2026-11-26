// POST /api/lab/refresh?source= → RefreshResult (contracts §9).
// Flagsmith answers 202 (empty body) and allows one refresh per ~5 min; 429 / "too soon" → RATE_LIMIT + retryAfterS.
import { revalidateTag } from 'next/cache';
import { DataSourceSchema, RefreshResultSchema, type RefreshResult } from '@/contracts/api';
import { resultsTag } from '@/server/cache';
import { sourceConfig } from '@/server/env';
import { redactPath, retryAfterSeconds } from '@/server/errors';
import { refreshResults } from '@/server/flagsmith';
import { isSameOrigin, json } from '@/server/http';

const TOO_SOON = /too soon|too many|rate|throttl|wait|recently|already requested/i;

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return json({ ok: false, upstreamStatus: 0 } satisfies RefreshResult, 403);
  const source = DataSourceSchema.safeParse(new URL(req.url).searchParams.get('source'));
  if (!source.success) return json({ ok: false, upstreamStatus: 0 } satisfies RefreshResult, 400);
  const cfg = sourceConfig(source.data);
  if (!cfg) return json({ ok: false, upstreamStatus: 0 } satisfies RefreshResult, 200);

  let call;
  try {
    call = await refreshResults(cfg.envKey, cfg.experimentId);
  } catch {
    return json(RefreshResultSchema.parse({ ok: false, upstreamStatus: 0 }), 502);
  }
  console.log(`[refresh] source=${source.data} path=${redactPath(call.path)} status=${call.status} ms=${call.ms}`);

  if (call.status >= 200 && call.status < 300) {
    revalidateTag(resultsTag(source.data), { expire: 0 });
    return json(RefreshResultSchema.parse({ ok: true, upstreamStatus: call.status }));
  }
  const tooSoon = call.status === 429 || (call.status === 400 && TOO_SOON.test(JSON.stringify(call.json ?? '')));
  if (tooSoon) {
    const retryAfterS = retryAfterSeconds(call.retryAfter, call.json);
    return json(RefreshResultSchema.parse({ ok: false, upstreamStatus: call.status, retryAfterS }), 429, {
      'Retry-After': String(retryAfterS),
    });
  }
  return json(RefreshResultSchema.parse({ ok: false, upstreamStatus: call.status }), 502);
}
