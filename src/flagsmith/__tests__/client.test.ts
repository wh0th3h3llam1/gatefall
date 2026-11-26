import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import type { SdkLike, GfClientOptions } from '../client';

register('../../../scripts/ts-hooks.mjs', import.meta.url);
const { createGfClient } = await import('../client');
const { resetMemoryIdentity } = await import('../identity');

interface FakeOpts {
  value?: string;
  inExperiment?: boolean;
  identifyFails?: boolean;
}

function fakeSdk({ value = 'near_miss', inExperiment = true, identifyFails = false }: FakeOpts = {}) {
  const calls: string[] = [];
  const events: { event: string; value?: unknown }[] = [];
  let identity: string | null = null;
  const sdk: SdkLike = {
    init: async (c) => {
      calls.push(`init:${c.enableEvents}:${c.cacheFlags}`);
    },
    identify: async (id) => {
      calls.push(`identify:${id}`);
      if (identifyFails) throw new Error('network');
      identity = id;
    },
    getValue: (key, o) => {
      calls.push(`getValue:${key}:${o?.skipAnalytics}`);
      return identity ? value : null;
    },
    getExperimentFlag: (key) => {
      calls.push(`getExperimentFlag:${key}`);
      events.push({ event: '$flag_exposure', value });
      return { enabled: true, value, experiment: { id: 543, name: 'x', inExperiment } };
    },
    trackEvent: (event, o) => {
      events.push({ event, value: o?.value });
    },
    flushEvents: async () => {
      calls.push('flush');
    },
  };
  return { sdk, calls, events };
}

const memStorage = () => {
  const m = new Map<string, string>();
  const s = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  return () => s;
};

function make(fake: ReturnType<typeof fakeSdk>, extra: Partial<GfClientOptions> = {}) {
  return createGfClient({ sdk: fake.sdk, envKey: 'test-key', envLabel: 'development', getStorage: memStorage(), ...extra });
}

test('identify loads the variant without recording an exposure', async () => {
  const f = fakeSdk();
  const c = make(f);
  assert.equal(await c.ensureIdentified({ device: 'fine' }), 'near_miss');
  assert.equal(c.getEndScreen(), 'near_miss');
  assert.ok(f.calls.includes('init:true:false'));
  assert.ok(f.calls.includes('getValue:end_screen:true'));
  assert.equal(f.events.length, 0);
  assert.equal(c.getDebugState().exposed, false);
});

test('run-1 events are held until the exposure, then sent after it; replay before exposure is dropped', async () => {
  const f = fakeSdk();
  const c = make(f);
  await c.ensureIdentified();
  c.trackRunStarted(1);
  c.trackReplay();
  c.trackRunFinished(120);
  assert.equal(f.events.length, 0);
  assert.deepEqual(c.recordExposure(), { inExperiment: true });
  c.trackReplay();
  assert.deepEqual(
    f.events.map((e) => e.event),
    ['$flag_exposure', 'run_started', 'run_finished', 'replay'],
  );
  assert.deepEqual(f.events[2], { event: 'run_finished', value: 120 });
  assert.equal(c.getDebugState().exposed, true);
});

test('recordExposure fires getExperimentFlag only once', async () => {
  const f = fakeSdk();
  const c = make(f);
  await c.ensureIdentified();
  c.recordExposure();
  c.recordExposure();
  assert.equal(f.calls.filter((x) => x.startsWith('getExperimentFlag')).length, 1);
});

test('identity not enrolled: no events at all', async () => {
  const f = fakeSdk({ inExperiment: false });
  const c = make(f);
  await c.ensureIdentified();
  c.trackRunStarted(1);
  assert.deepEqual(c.recordExposure(), { inExperiment: false });
  c.trackReplay();
  c.trackShare();
  assert.deepEqual(
    f.events.map((e) => e.event),
    ['$flag_exposure'],
  );
});

test('identify failure: scorecard, never exposed, no events', async () => {
  const f = fakeSdk({ identifyFails: true });
  const c = make(f);
  assert.equal(await c.ensureIdentified(), 'scorecard');
  c.trackRunStarted(1);
  assert.deepEqual(c.recordExposure(), { inExperiment: false });
  c.trackReplay();
  assert.equal(
    f.calls.some((x) => x.startsWith('getExperimentFlag')),
    false,
  );
  assert.equal(f.events.length, 0);
});

test('identify that hangs times out to scorecard', async () => {
  const f = fakeSdk();
  f.sdk.identify = () => new Promise(() => {});
  const c = make(f, { identifyTimeoutMs: 20 });
  assert.equal(await c.ensureIdentified(), 'scorecard');
  assert.deepEqual(c.recordExposure(), { inExperiment: false });
});

test('missing env key: scorecard, no exposure', async () => {
  const f = fakeSdk();
  const c = make(f, { envKey: undefined });
  assert.equal(await c.ensureIdentified(), 'scorecard');
  assert.deepEqual(c.recordExposure(), { inExperiment: false });
});

test('identity without persistent storage is never exposed', async () => {
  resetMemoryIdentity();
  const f = fakeSdk();
  const c = make(f, { getStorage: () => null });
  await c.ensureIdentified();
  assert.deepEqual(c.recordExposure(), { inExperiment: false });
  assert.equal(f.events.length, 0);
});

test('?as=demo_* works only in development', async () => {
  const dev = fakeSdk();
  await make(dev, { getSearch: () => '?as=demo_control' }).ensureIdentified();
  assert.ok(dev.calls.includes('identify:qa_probe_dev_1'));

  const prod = fakeSdk();
  await make(prod, { envLabel: 'production', getSearch: () => '?as=demo_control' }).ensureIdentified();
  const id = prod.calls.find((x) => x.startsWith('identify:'));
  assert.match(id ?? '', /^identify:gf_[0-9a-f-]{36}$/);
});

test('flush updates the debug state', async () => {
  const f = fakeSdk();
  const c = make(f, { now: () => Date.UTC(2026, 10, 26) });
  await c.ensureIdentified();
  c.recordExposure();
  c.trackRunStarted(2);
  assert.equal(c.getDebugState().queued, 1);
  await c.flush();
  const s = c.getDebugState();
  assert.deepEqual({ queued: s.queued, lastFlushAt: s.lastFlushAt }, { queued: 0, lastFlushAt: '2026-11-26T00:00:00.000Z' });
});
