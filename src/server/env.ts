import 'server-only';
import type { DataSource, EnvLabel } from '@/contracts/types';
import { EnvLabelSchema } from '@/contracts/api';

export interface SourceConfig {
  source: DataSource;
  envKey: string;
  experimentId: number;
  variantOptionId: number | null;
}

const SUFFIX: Record<DataSource, string> = { real: 'REAL', sim: 'SIM' };

/** Resolves the env key + experiment id for a source. Returns null when not configured. */
export function sourceConfig(source: DataSource): SourceConfig | null {
  const s = SUFFIX[source];
  const envKey = process.env[`FLAGSMITH_ENV_KEY_${s}`];
  const experimentId = Number(process.env[`FLAGSMITH_EXPERIMENT_ID_${s}`]);
  const variant = Number(process.env[`FLAGSMITH_VARIANT_OPTION_ID_${s}`]);
  if (!envKey || !Number.isInteger(experimentId) || experimentId <= 0 || !process.env.FLAGSMITH_ADMIN_API_KEY) return null;
  return { source, envKey, experimentId, variantOptionId: Number.isInteger(variant) && variant > 0 ? variant : null };
}

export function configuredSources(): DataSource[] {
  return (['real', 'sim'] as const).filter((s) => sourceConfig(s) !== null);
}

export function envLabel(): EnvLabel {
  const parsed = EnvLabelSchema.safeParse(process.env.NEXT_PUBLIC_GF_ENV_LABEL);
  return parsed.success ? parsed.data : 'development';
}
