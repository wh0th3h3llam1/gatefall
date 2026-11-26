// POST /api/lab/operator { passcode } → { ok } + gf_op cookie (contracts §9, 04 T4).
import { OperatorRequestSchema } from '@/contracts/api';
import { isSameOrigin, json, readJson } from '@/server/http';
import {
  clientIp,
  lockedForS,
  operatorCookieHeader,
  operatorEnabled,
  passcodeMatches,
  recordFail,
  signOperator,
} from '@/server/operator';

export async function POST(req: Request) {
  if (!operatorEnabled()) return json({ ok: false }, 503);
  if (!isSameOrigin(req)) return json({ ok: false }, 403);

  const ip = clientIp(req);
  const wait = lockedForS(ip);
  if (wait > 0) return json({ ok: false }, 429, { 'Retry-After': String(wait) });

  const body = OperatorRequestSchema.safeParse(await readJson(req));
  if (!body.success || !passcodeMatches(body.data.passcode)) {
    recordFail(ip);
    console.warn('[operator] rejected passcode attempt');
    return json({ ok: false }, 401);
  }
  console.log('[operator] cookie issued');
  return json({ ok: true }, 200, { 'Set-Cookie': operatorCookieHeader(signOperator()) });
}
