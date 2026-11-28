// HTTP API schemas (zod). Contract: 01_SHARED_CONTRACTS.md §9. C implements, B consumes.
import { z } from 'zod';

export const DataSourceSchema = z.enum(['real', 'sim']);
// M7: the results route also serves 'dev' (development env, read only) for the Run-the-demo mode.
// Ship and refresh keep DataSourceSchema, so they still reject 'dev'.
export const LabSourceSchema = z.enum(['real', 'sim', 'dev']);
export type LabSource = z.infer<typeof LabSourceSchema>;
export const EnvLabelSchema = z.enum(['production', 'simulation', 'development']);
export const VariantKeySchema = z.enum(['control', 'near_miss']);

export const PublicConfigSchema = z.object({
  envLabel: EnvLabelSchema,
  sources: z.array(DataSourceSchema),
  operatorEnabled: z.boolean(),
  flag: z.object({ name: z.literal('end_screen'), control: z.literal('scorecard'), variant: z.literal('near_miss') }),
  metrics: z.object({ primary: z.literal('replay') }),
  hypothesis: z.string(),
});
export type PublicConfig = z.infer<typeof PublicConfigSchema>;

const UpstreamSchema = z.object({
  method: z.enum(['GET', 'POST']),
  path: z.string(),
  status: z.number(),
  ms: z.number(),
});

export const ExperimentSummarySchema = z.object({
  id: z.number(),
  name: z.string(),
  hypothesis: z.string(),
  status: z.string(),
  startedAt: z.string().nullable(),
  endedAt: z.string().nullable(),
  rolloutDecision: z.enum(['control', 'variant', 'disable']).nullable(),
});
export type ExperimentSummary = z.infer<typeof ExperimentSummarySchema>;

export const LabResultsSchema = z.object({
  source: DataSourceSchema,
  fetchedAt: z.string(),
  upstream: UpstreamSchema,
  experiment: ExperimentSummarySchema.nullable(),
  // Normalised from Flagsmith's REAL shape (tests/fixtures/results.sim.json), NOT the OpenAPI one:
  // { results: { as_of, is_final, payload: { metrics: [{ metric_id, variants: { control:{n,sum,sum_squares}, near_miss:{…} },
  //   inference: { near_miss: { lift, ci_low, ci_high, chance_to_win } | null } }], srm_p_value, exposures_timeseries } } }
  results: z
    .object({
      asOf: z.string(),
      isFinal: z.boolean(),
      srmPValue: z.number().nullable(),
      metrics: z.array(
        z.object({
          metricId: z.number(),
          name: z.string(),
          role: z.enum(['primary', 'secondary', 'guardrail']),
          aggregation: z.enum(['count', 'sum', 'mean', 'occurrence']),
          variants: z.array(
            z.object({ key: VariantKeySchema, n: z.number(), sum: z.number(), mean: z.number() }),
          ),
          // inference for near_miss vs control; null below Flagsmith's sample threshold
          inference: z
            .object({ lift: z.number(), ciLow: z.number(), ciHigh: z.number(), chanceToWin: z.number() })
            .nullable(),
        }),
      ),
      exposuresTimeseries: z.array(
        z.object({ bucket: z.string(), control: z.number(), near_miss: z.number() }),
      ),
    })
    .nullable(),
  exposures: z.array(z.object({ key: VariantKeySchema, count: z.number() })).optional(),
  raw: z.object({ experiment: z.unknown(), results: z.unknown(), exposures: z.unknown().optional() }),
  error: z
    .object({
      code: z.enum(['NOT_COMPUTED', 'UPSTREAM', 'AUTH', 'RATE_LIMIT', 'CONFIG']),
      message: z.string(),
    })
    .optional(),
});
export type LabResults = z.infer<typeof LabResultsSchema>;
// What GET /api/lab/results returns: LabResults, plus source 'dev' (M7 demo). The Lab keeps LabResults.
export const LabResultsResponseSchema = LabResultsSchema.extend({ source: LabSourceSchema });
export type LabResultsResponse = z.infer<typeof LabResultsResponseSchema>;

export const RefreshResultSchema = z.object({
  ok: z.boolean(),
  upstreamStatus: z.number(),
  retryAfterS: z.number().optional(),
});
export type RefreshResult = z.infer<typeof RefreshResultSchema>;

export const OperatorRequestSchema = z.object({ passcode: z.string().min(1).max(200) });

export const ShipRequestSchema = z.object({
  decision: z.enum(['variant', 'control']),
  confirm: z.literal('SHIP'),
});
export type ShipRequest = z.infer<typeof ShipRequestSchema>;

export const ShipResultSchema = z.object({
  ok: z.boolean(),
  upstream: z.object({
    method: z.literal('POST'),
    path: z.string(),
    status: z.number(),
    requestBody: z.record(z.string(), z.unknown()),
    responseBody: z.unknown(),
  }),
  experiment: ExperimentSummarySchema.nullable(),
  error: z
    .object({
      code: z.enum(['NOT_OPERATOR', 'ALREADY_COMPLETED', 'UPSTREAM', 'CONFIG']),
      message: z.string(),
    })
    .optional(),
});
export type ShipResult = z.infer<typeof ShipResultSchema>;

export const HealthSchema = z.object({ ok: z.literal(true), envLabel: EnvLabelSchema, commit: z.string() });
