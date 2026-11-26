// GET /api/config → PublicConfig (contracts §9). Env-only, so Next prerenders it at build time.
import { PublicConfigSchema, type PublicConfig } from '@/contracts/api';
import { FLAG_END_SCREEN, VALUE_CONTROL, VALUE_NEAR_MISS, EV_REPLAY, HYPOTHESIS } from '@/flagsmith/names';
import { configuredSources, envLabel } from '@/server/env';
import { operatorEnabled } from '@/server/operator';

export async function GET() {
  const body: PublicConfig = PublicConfigSchema.parse({
    envLabel: envLabel(),
    sources: configuredSources(),
    operatorEnabled: operatorEnabled(),
    flag: { name: FLAG_END_SCREEN, control: VALUE_CONTROL, variant: VALUE_NEAR_MISS },
    metrics: { primary: EV_REPLAY },
    hypothesis: HYPOTHESIS,
  });
  return Response.json(body, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300' } });
}
