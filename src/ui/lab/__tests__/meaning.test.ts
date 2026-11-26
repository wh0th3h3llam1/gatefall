// "What this means" template rules. See src/game/__tests__/nearMiss.test.ts for the resolve hook.
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LabResults } from '../../../contracts/api';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier)) {
      try {
        return next(specifier + '.ts', context);
      } catch {
        /* fall through */
      }
    }
    return next(specifier, context);
  },
});

const { whatThisMeans, armCounts } = await import('../meaning');

function lab(inference: { lift: number; ciLow: number; ciHigh: number; chanceToWin: number } | null, srm: number | null = null): LabResults {
  return {
    source: 'sim',
    fetchedAt: '2026-11-26T05:55:00Z',
    upstream: { method: 'GET', path: '/x', status: 200, ms: 1 },
    experiment: null,
    results: {
      asOf: '2026-11-26T05:54:36Z',
      isFinal: false,
      srmPValue: srm,
      metrics: [
        {
          metricId: 539,
          name: 'Replayed',
          role: 'primary',
          aggregation: 'occurrence',
          variants: [
            { key: 'control', n: 96, sum: 34, mean: 34 / 96 },
            { key: 'near_miss', n: 64, sum: 23, mean: 23 / 64 },
          ],
          inference,
        },
      ],
      exposuresTimeseries: [],
    },
    raw: { experiment: null, results: null },
  };
}

test('no inference yet: players per arm', () => {
  assert.equal(
    whatThisMeans(lab(null)),
    'Not enough players yet: 96 and 64. Flagsmith judges once each version has enough players.',
  );
});

test('results null: counts come from exposures', () => {
  const r = { ...lab(null), results: null, exposures: [{ key: 'control' as const, count: 31 }, { key: 'near_miss' as const, count: 29 }] };
  assert.deepEqual(armCounts(r), { control: 31, near_miss: 29 });
  assert.equal(whatThisMeans(r), 'Not enough players yet: 31 and 29. Flagsmith judges once each version has enough players.');
});

test('in between: the leader and its chance, keep collecting', () => {
  assert.equal(
    whatThisMeans(lab({ lift: 0.0147, ciLow: -0.42, ciHigh: 0.45, chanceToWin: 0.5265 })),
    'Near miss is ahead with a 53% chance to be better, below the 95% bar. Keep collecting.',
  );
  assert.equal(
    whatThisMeans(lab({ lift: -0.1, ciLow: -0.4, ciHigh: 0.2, chanceToWin: 0.3 })),
    'Scorecard is ahead with a 70% chance to be better, below the 95% bar. Keep collecting.',
  );
});

test('near miss decisive', () => {
  assert.equal(
    whatThisMeans(lab({ lift: 0.214, ciLow: 0.051, ciHigh: 0.377, chanceToWin: 0.97 })),
    'Near miss replays 21.4% more often (95% interval 5.1% to 37.7%), and Flagsmith gives it a 97% chance to be better. Ready to ship.',
  );
});

test('scorecard decisive, with a sample-ratio mismatch warning', () => {
  const s = whatThisMeans(lab({ lift: -0.2, ciLow: -0.3, ciHigh: -0.1, chanceToWin: 0.02 }, 0.004));
  assert.equal(
    s,
    "Scorecard replays 25.0% more often (95% interval 11.1% to 42.9%), and Flagsmith gives it a 98% chance to be better. Ready to ship. Flagsmith flags a sample-ratio mismatch; don't act on this yet.",
  );
});
