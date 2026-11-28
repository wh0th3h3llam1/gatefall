import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import type { IFlags } from '@flagsmith/flagsmith/types';
import type { RemoteSdk, RemoteFlags } from '../remote';

register('../../../scripts/ts-hooks.mjs', import.meta.url);
const { toRemoteFlags, clampDemoSpeed, createRemoteFlagsStore, getRemoteFlags, REMOTE_DEFAULTS } = await import('../remote');

const flags = (over: Partial<Record<'demo_mode' | 'site_banner' | 'demo_speed', { enabled: boolean; value: unknown }>>): IFlags =>
  Object.fromEntries(Object.entries(over).map(([k, v]) => [k, { enabled: v.enabled, value: v.value as string }]));

test('defaults when Flagsmith gave nothing', () => {
  assert.deepEqual(REMOTE_DEFAULTS, { demoMode: true, banner: null, demoSpeed: 1 });
  assert.deepEqual(toRemoteFlags(null), REMOTE_DEFAULTS);
  assert.deepEqual(toRemoteFlags({}), REMOTE_DEFAULTS);
});

test('the live default state (all 3 envs, setup-log #20) maps to the defaults', () => {
  const live = flags({ demo_mode: { enabled: true, value: null }, site_banner: { enabled: false, value: '' }, demo_speed: { enabled: true, value: 1 } });
  assert.deepEqual(toRemoteFlags(live), REMOTE_DEFAULTS);
});

test('demo_mode off hides the demo; banner shows only when enabled and non-empty', () => {
  assert.equal(toRemoteFlags(flags({ demo_mode: { enabled: false, value: null } })).demoMode, false);
  assert.equal(toRemoteFlags(flags({ site_banner: { enabled: false, value: 'Hello' } })).banner, null);
  assert.equal(toRemoteFlags(flags({ site_banner: { enabled: true, value: '   ' } })).banner, null);
  assert.equal(toRemoteFlags(flags({ site_banner: { enabled: true, value: '  Live now  ' } })).banner, 'Live now');
});

test('demo_speed is clamped to 0.5..3 and falls back to 1', () => {
  assert.equal(clampDemoSpeed(0.1), 0.5);
  assert.equal(clampDemoSpeed(5), 3);
  assert.equal(clampDemoSpeed('2'), 2);
  assert.equal(clampDemoSpeed(1.5), 1.5);
  assert.equal(clampDemoSpeed('fast'), 1);
  assert.equal(clampDemoSpeed(''), 1);
  assert.equal(clampDemoSpeed(null), 1);
  assert.equal(toRemoteFlags(flags({ demo_speed: { enabled: true, value: '9' } })).demoSpeed, 3);
  assert.equal(toRemoteFlags(flags({ demo_speed: { enabled: false, value: '2' } })).demoSpeed, 1);
});

test('unreachable Flagsmith keeps the defaults', async () => {
  const sdk: RemoteSdk = {
    init: async () => {
      throw new Error('offline');
    },
    getFlags: async () => {
      throw new Error('offline');
    },
    getAllFlags: () => ({}),
  };
  const store = createRemoteFlagsStore({ sdk, envKey: 'k', pollMs: 5 });
  const seen: RemoteFlags[] = [];
  store.subscribe((f) => seen.push(f));
  await new Promise((r) => setTimeout(r, 20));
  store.stop();
  assert.deepEqual(seen, [REMOTE_DEFAULTS]);
  assert.deepEqual(store.get(), REMOTE_DEFAULTS);
});

test('a flag change picked up by the poll notifies subscribers once per change', async () => {
  let current: IFlags = {};
  const sdk: RemoteSdk = { init: async () => {}, getFlags: async () => {}, getAllFlags: () => current };
  const store = createRemoteFlagsStore({ sdk, envKey: 'k', pollMs: 5 });
  const seen: RemoteFlags[] = [];
  store.subscribe((f) => seen.push(f));
  current = flags({ site_banner: { enabled: true, value: 'Maintenance at 10:00' }, demo_speed: { enabled: true, value: '2' } });
  await new Promise((r) => setTimeout(r, 30));
  store.stop();
  assert.deepEqual(seen, [REMOTE_DEFAULTS, { demoMode: true, banner: 'Maintenance at 10:00', demoSpeed: 2 }]);
});

test('without an env key nothing is fetched', () => {
  let inits = 0;
  const sdk: RemoteSdk = { init: async () => void inits++, getFlags: async () => {}, getAllFlags: () => ({}) };
  createRemoteFlagsStore({ sdk, envKey: undefined }).get();
  assert.equal(inits, 0);
});

test('server side (no window) always returns the defaults', () => {
  assert.deepEqual(getRemoteFlags(), REMOTE_DEFAULTS);
});
