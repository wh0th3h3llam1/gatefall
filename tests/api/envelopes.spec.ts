// Contract envelopes for C's route handlers (01 §9, 04 "Tests"). Schemas are the Lead's zod
// schemas in src/contracts/api.ts, so these tests and the app can never drift apart.
import { expect, test, type APIResponse } from '@playwright/test';
import {
  HealthSchema,
  LabResultsSchema,
  PublicConfigSchema,
  RefreshResultSchema,
} from '../../src/contracts/api';
import { findSecrets, qaEnv } from '../support/env';
import { ready, waiting } from '../support/features';

test.beforeEach(() => {
  test.fixme(!ready('api'), waiting('api'));
});

async function json(res: APIResponse) {
  const text = await res.text();
  expect(findSecrets(text), `secrets in ${res.url()}`).toEqual([]);
  if (qaEnv().devEnvKey) {
    // The dev key is public in the browser, but must still be REDACTED in upstream paths.
    expect(text.includes(`/environments/${qaEnv().devEnvKey}/`), 'env key redacted in upstream.path').toBe(false);
  }
  return JSON.parse(text);
}

test('GET /api/health → { ok: true, envLabel: development, commit }', async ({ request }) => {
  const res = await request.get('/api/health');
  expect(res.status()).toBe(200);
  const body = HealthSchema.parse(await json(res));
  expect(body.envLabel).toBe('development');
});

test('GET /api/config → PublicConfig', async ({ request }) => {
  const res = await request.get('/api/config');
  expect(res.status()).toBe(200);
  const body = PublicConfigSchema.parse(await json(res));
  expect(body.envLabel).toBe('development');
  expect(body.sources).toEqual(expect.arrayContaining(['real', 'sim']));
  expect(body.flag).toEqual({ name: 'end_screen', control: 'scorecard', variant: 'near_miss' });
  expect(body.metrics.primary).toBe('replay');
  expect(body.hypothesis).toMatch(/^If the end screen replays the marble you lost/);
  expect(res.headers()['content-type']).toMatch(/application\/json/);
});

for (const source of ['sim', 'real'] as const) {
  test(`GET /api/lab/results?source=${source} → LabResults`, async ({ request }) => {
    const res = await request.get(`/api/lab/results?source=${source}`);
    expect(res.status()).toBe(200);
    const body = LabResultsSchema.parse(await json(res));
    expect(body.source).toBe(source);
    expect(Number.isNaN(Date.parse(body.fetchedAt))).toBe(false);
    expect(body.upstream.method).toBe('GET');
    expect(body.upstream.path).toMatch(/\/environments\/\*{3}\/experiments\/\d+\/results\//);
    expect(body.raw).toHaveProperty('experiment');
    expect(body.raw).toHaveProperty('results');
    if (body.results === null) {
      // Not computed: exposures fill in the enrolled counts, and the error says so.
      expect(body.exposures, 'exposures when results are null').toBeDefined();
      expect(body.error?.code).toBe('NOT_COMPUTED');
    } else {
      const primary = body.results.metrics.filter((m) => m.role === 'primary');
      expect(primary, 'exactly one primary metric').toHaveLength(1);
      expect(primary[0].variants.map((v) => v.key).sort()).toEqual(['control', 'near_miss']);
      for (const v of primary[0].variants) {
        expect(v.sum).toBeLessThanOrEqual(v.n);
        expect(v.mean).toBeCloseTo(v.n ? v.sum / v.n : 0, 6);
      }
      if (primary[0].inference) {
        expect(primary[0].inference.chanceToWin).toBeGreaterThanOrEqual(0);
        expect(primary[0].inference.chanceToWin).toBeLessThanOrEqual(1);
        expect(primary[0].inference.ciLow).toBeLessThanOrEqual(primary[0].inference.ciHigh);
      }
    }
  });
}

test('GET /api/lab/results is cached ~60 s per source (same fetchedAt on a quick repeat)', async ({ request }) => {
  const a = LabResultsSchema.parse(await (await request.get('/api/lab/results?source=sim')).json());
  const b = LabResultsSchema.parse(await (await request.get('/api/lab/results?source=sim')).json());
  expect(b.fetchedAt).toBe(a.fetchedAt);
});

test('POST /api/lab/refresh twice → second maps to RATE_LIMIT with retryAfterS', async ({ request }) => {
  // source=real is the DEVELOPMENT experiment on the QA server, so the sim refresh budget used in
  // rehearsals is never spent by tests.
  const first = RefreshResultSchema.parse(await json(await request.post('/api/lab/refresh?source=real')));
  // Flagsmith returns 202 for an accepted refresh. If a refresh ran < 5 min ago, the first is already limited.
  if (first.ok) expect(first.upstreamStatus).toBe(202);
  const second = RefreshResultSchema.parse(await json(await request.post('/api/lab/refresh?source=real')));
  expect(second.ok).toBe(false);
  expect(second.retryAfterS).toBeGreaterThan(0);
  expect(second.retryAfterS).toBeLessThanOrEqual(300);
});
