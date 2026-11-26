// Dev-only `?as=` override (contracts §10). Works only when envLabel === 'development'.
// Bucketing found by the Lead with the Node SDK in development (setup-log.md #12) and re-checked by
// `npm run verify:live -- --env development` on every run.
import type { EndScreenVariant } from '../contracts/types';

export const DEMO_IDENTITIES = {
  demo_control: { identity: 'qa_probe_dev_1', variant: 'scorecard' },
  demo_near_miss: { identity: 'qa_probe_dev_0', variant: 'near_miss' },
} as const satisfies Record<string, { identity: string; variant: EndScreenVariant }>;

export type DemoKey = keyof typeof DEMO_IDENTITIES;

export function isDemoKey(value: unknown): value is DemoKey {
  return typeof value === 'string' && Object.hasOwn(DEMO_IDENTITIES, value);
}
