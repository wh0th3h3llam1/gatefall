import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import type { DemoCall, DemoSdk } from '../demoClient';

register('../../../scripts/ts-hooks.mjs', import.meta.url);
const { createDemoSession } = await import('../demoClient');

const KEY = 'dev-client-key';

/** Platform fetch stand-in: answers by path; the results route gets a valid 'dev' envelope. */
const baseFetch: typeof fetch = async (input) => {
  const url = String(input);
  if (url.startsWith('/api/lab/results')) {
    return Response.json({
      source: 'dev',
      fetchedAt: '2026-11-27T00:00:00.000Z',
      upstream: { method: 'GET', path: '/environments/***/experiments/698/results/', status: 200, ms: 300 },
      experiment: null,
      results: null,
      raw: { experiment: null, results: { results: null } },
      error: { code: 'NOT_COMPUTED', message: 'not computed yet' },
    });
  }
  return new Response(null, { status: url.includes('events') ? 202 : 200 });
};

/** Fake SDK that makes its "requests" through the fetch init() hands it, like 12.4.0 does. */
function fakeSdk(opts: { failInit?: boolean; foreignKey?: boolean } = {}) {
  let f: typeof fetch | undefined;
  const req = (url: string) =>
    f!(url, { headers: { 'X-Environment-Key': opts.foreignKey ? 'someone-else' : KEY } }).then(() => undefined);
  const events: string[] = [];
  const sdk: DemoSdk = {
    init: async (c) => {
      f = c.fetch;
      if (opts.failInit) throw new Error('network down');
      await req('https://edge.api.flagsmith.com/api/v1/flags/');
    },
    identify: (id) => req(`https://edge.api.flagsmith.com/api/v1/identities/?identifier=${id}`),
    getExperimentFlag: () => {
      events.push('$flag_exposure');
      return { enabled: true, value: 'near_miss', experiment: { id: 698, name: 'End-screen near miss', inExperiment: true } };
    },
    trackEvent: (e) => void events.push(e),
    flushEvents: () => req('https://events.api.flagsmith.com/v1/events'),
  };
  return { sdk, events };
}

async function runAll(opts?: Parameters<typeof fakeSdk>[0]) {
  const calls: DemoCall[] = [];
  const fake = fakeSdk(opts);
  const s = createDemoSession((c) => calls.push(c), { sdk: fake.sdk, envKey: KEY, fetch: baseFetch, uuid: () => 'ABCDEF12-0000-4000-8000-000000000000', device: 'fine' });
  await s.start();
  await s.runStarted();
  await s.runFinished(120);
  const arm = await s.exposeEndScreen();
  await s.replay();
  const results = await s.results();
  return { calls, s, arm, results, events: fake.events };
}

test('every call goes through onCall with the right kind and a real result', async () => {
  const { calls, s, arm, results, events } = await runAll();
  assert.equal(s.identity, 'gf_demo_abcdef12');
  assert.equal(arm, 'near_miss');
  assert.equal(results?.source, 'dev');
  assert.deepEqual(
    calls.map((c) => c.kind),
    ['sdk', 'sdk', 'sdk', 'sdk', 'sdk', 'sdk', 'admin'],
  );
  assert.deepEqual(
    calls.map((c) => c.id),
    [1, 2, 3, 4, 5, 6, 7],
  );
  assert.ok(calls.every((c) => c.ok));
  assert.match(calls[0].result, /^200 edge\/api\/v1\/flags\/$/);
  assert.match(calls[1].call, /^identify\("gf_demo_abcdef12"/);
  assert.match(calls[1].result, /^200 edge\/api\/v1\/identities\/$/);
  assert.match(calls[2].call, /trackEvent\("run_started"/);
  assert.equal(calls[2].result, '202 events/v1/events');
  assert.match(calls[3].call, /trackEvent\("run_finished", \{ value: 120 \}\)/);
  assert.match(calls[4].call, /^getExperimentFlag\("end_screen"\)/);
  assert.equal(calls[4].result, 'near_miss (experiment 698, enrolled) · 202 events/v1/events');
  assert.match(calls[5].call, /trackEvent\("replay"\)/);
  assert.equal(calls[6].call, 'GET /api/lab/results?source=dev');
  assert.equal(calls[6].result, '200 · NOT_COMPUTED');
  assert.deepEqual(events, ['run_started', 'run_finished', '$flag_exposure', 'replay']);
  for (const c of calls) assert.ok(!Number.isNaN(Date.parse(c.at)) && c.ms >= 0);
});

test('a failed init is reported (ok: false) and nothing rejects or is sent', async () => {
  const { calls, arm, events } = await runAll({ failInit: true });
  assert.equal(calls[0].ok, false);
  assert.match(calls[0].result, /network down/);
  assert.equal(arm, 'scorecard');
  assert.ok(!calls.some((c) => c.call.startsWith('identify')));
  assert.deepEqual(
    calls.slice(1, 5).map((c) => [c.kind, c.ok, c.result.startsWith('skipped')]),
    [
      ['sdk', false, true],
      ['sdk', false, true],
      ['sdk', false, true],
      ['sdk', false, true],
    ],
  );
  assert.equal(calls[5].kind, 'admin');
  assert.deepEqual(events, []);
});

test('requests made with another env key are never shown as demo statuses', async () => {
  const { calls } = await runAll({ foreignKey: true });
  assert.match(calls[0].result, /^ok \d+ ms$/);
  assert.ok(calls.every((c) => !/^\d{3} edge/.test(c.result)));
});

test('no demo key: one failed init row, no SDK calls', async () => {
  const calls: DemoCall[] = [];
  const fake = fakeSdk();
  const s = createDemoSession((c) => calls.push(c), { sdk: fake.sdk, envKey: '', fetch: baseFetch });
  await s.start();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].ok, false);
});
