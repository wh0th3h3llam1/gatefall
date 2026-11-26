// GET /api/health → { ok: true, envLabel, commit } (contracts §9).
import { HealthSchema } from '@/contracts/api';
import { envLabel } from '@/server/env';

export async function GET() {
  const body = HealthSchema.parse({
    ok: true,
    envLabel: envLabel(),
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
  });
  return Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
