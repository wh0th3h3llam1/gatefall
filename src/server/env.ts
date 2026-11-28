import 'server-only';
import type { DataSource, EnvLabel } from '@/contracts/types';
import { EnvLabelSchema, type LabSource } from '@/contracts/api';

export interface SourceConfig {
  source: LabSource;
  envKey: string;
  experimentId: number;
  variantOptionId: number | null;
}

// 'dev' (M7) is read only: the results route uses it; ship and refresh parse DataSourceSchema and never see it.
const SUFFIX: Record<LabSource, string> = { real: 'REAL', sim: 'SIM', dev: 'DEV' };

/** Resolves the env key + experiment id for a source. Returns null when not configured. */
export function sourceConfig(source: LabSource): SourceConfig | null {
  const s = SUFFIX[source];
  const envKey = process.env[`FLAGSMITH_ENV_KEY_${s}`];
  const experimentId = Number(process.env[`FLAGSMITH_EXPERIMENT_ID_${s}`]);
  const variant = Number(process.env[`FLAGSMITH_VARIANT_OPTION_ID_${s}`]);
  if (!envKey || !Number.isInteger(experimentId) || experimentId <= 0 || !process.env.FLAGSMITH_ADMIN_API_KEY) return null;
  // dev never ships, so it never gets a variant option id
  const variantOptionId = source !== 'dev' && Number.isInteger(variant) && variant > 0 ? variant : null;
  return { source, envKey, experimentId, variantOptionId };
}

export function configuredSources(): DataSource[] {
  return (['real', 'sim'] as const).filter((s) => sourceConfig(s) !== null);
}

export function envLabel(): EnvLabel {
  const parsed = EnvLabelSchema.safeParse(process.env.NEXT_PUBLIC_GF_ENV_LABEL);
  return parsed.success ? parsed.data : 'development';
}
