import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';

register('../../../scripts/ts-hooks.mjs', import.meta.url);
const { mapResults, mapExperiment, mapExposures, metricRole, primaryMetric, leadingArm } = await import('../mapResults');
const { LabResultsSchema } = await import('../../contracts/api');

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../tests/fixtures/${name}`, import.meta.url), 'utf8'));

const simResults = fixture('results.sim.json');
const simExperiment = fixture('experiment.sim.json');

test('sim fixture (real response, inference present) maps every metric with names and roles', () => {
  const r = mapResults(simExperiment, simResults);
  assert.ok(r);
  assert.equal(r.asOf, '2026-11-26T05:54:36.598110Z');
  assert.equal(r.isFinal, false);
  assert.equal(r.srmPValue, null);
  assert.deepEqual(
    r.metrics.map((m) => [m.metricId, m.name, m.role, m.aggregation]),
    [
      [539, 'Replayed', 'primary', 'occurrence'],
      [540, 'Replays per player', 'secondary', 'count'],
      [541, 'Runs finished', 'guardrail', 'count'],
    ],
  );
  const primary = primaryMetric(r);
  assert.ok(primary);
  assert.deepEqual(primary.variants, [
    { key: 'control', n: 96, sum: 34, mean: 34 / 96 },
    { key: 'near_miss', n: 64, sum: 23, mean: 23 / 64 },
  ]);
  assert.deepEqual(primary.inference, {
    lift: 0.014705882352941124,
    ciLow: -0.41869649175710083,
    ciHigh: 0.4481082564629831,
    chanceToWin: 0.5265117209979993,
  });
  assert.deepEqual(r.exposuresTimeseries, [{ bucket: '2026-11-26T05:00:00+00:00', control: 96, near_miss: 64 }]);
});

test('dev fixture (real response below the sample threshold) has null inference', () => {
  const r = mapResults(fixture('experiment.dev.json'), fixture('results.dev.json'));
  assert.ok(r);
  assert.equal(r.metrics.length, 3);
  assert.equal(primaryMetric(r)?.name, 'Replayed');
  for (const m of r.metrics) assert.equal(m.inference, null);
});

test('{ results: null } (not computed yet) maps to null', () => {
  assert.equal(mapResults(simExperiment, fixture('results.prod-empty.json')), null);
  assert.equal(mapResults(null, null), null);
});

test('OpenAPI-shaped body (not what the live API returns) maps to null without throwing', () => {
  assert.equal(mapResults(simExperiment, fixture('results.openapi.json')), null);
});

test('without the experiment detail, metrics fall back to ids and stay schema-valid', () => {
  const r = mapResults(null, simResults);
  assert.ok(r);
  assert.deepEqual(
    r.metrics.map((m) => m.name),
    ['Metric 539', 'Metric 540', 'Metric 541'],
  );
  assert.ok(r.metrics.every((m) => m.role === 'secondary'));
});

test('a mapped LabResults passes the contract zod schema', () => {
  const lab = {
    source: 'sim',
    fetchedAt: new Date().toISOString(),
    upstream: { method: 'GET', path: '/environments/***/experiments/544/results/', status: 200, ms: 640 },
    experiment: mapExperiment(simExperiment),
    results: mapResults(simExperiment, simResults),
    exposures: mapExposures(fixture('exposures.sim.json')),
    raw: { experiment: simExperiment, results: simResults },
  };
  assert.doesNotThrow(() => LabResultsSchema.parse(lab));
  const empty = {
    ...lab,
    results: mapResults(simExperiment, fixture('results.prod-empty.json')),
    error: { code: 'NOT_COMPUTED', message: 'not computed yet' },
  };
  assert.doesNotThrow(() => LabResultsSchema.parse(empty));
});

test('experiment summary and exposures', () => {
  assert.deepEqual(mapExperiment(simExperiment), {
    id: 544,
    name: 'End-screen near miss',
    hypothesis: (simExperiment as { hypothesis: string }).hypothesis,
    status: 'running',
    startedAt: '2026-11-26T05:52:50.691394Z',
    endedAt: null,
    rolloutDecision: null,
  });
  assert.equal(mapExperiment({ detail: 'Not found.' }), null);
  assert.deepEqual(mapExposures(fixture('exposures.sim.json')), [
    { key: 'control', count: 96 },
    { key: 'near_miss', count: 64 },
  ]);
  assert.equal(mapExposures({ exposures: null }), undefined);
});

test('metric roles follow expected_direction', () => {
  assert.equal(metricRole('occurrence', 'increase'), 'primary');
  assert.equal(metricRole('count', 'increase'), 'secondary');
  assert.equal(metricRole('count', 'not_decrease'), 'guardrail');
  assert.equal(metricRole('occurrence', 'not_increase'), 'guardrail');
});

test('leading arm thresholds (contracts §9)', () => {
  assert.equal(leadingArm(0.95), 'near_miss');
  assert.equal(leadingArm(0.5265), null);
  assert.equal(leadingArm(0.05), 'scorecard');
  assert.equal(leadingArm(null), null);
});
