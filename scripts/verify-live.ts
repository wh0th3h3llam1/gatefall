// Live end-to-end check of the Flagsmith wiring, through the SAME client.ts wrapper the browser uses
// (driven by the real @flagsmith/flagsmith 12.4.0 SDK, given Node's fetch).
//
//   npm run verify:live -- --env development      (default)
//   npm run verify:live -- --env simulation
//   npm run verify:live -- --env production --confirm-prod
//
// development / simulation: fresh gf_<uuid> → identify → variant → recordExposure (getExperimentFlag)
//   → run_started, run_finished, replay → flushEvents → poll the warehouse until the events land.
// production: the team's ONE probe identity qa_probe_<YYYYMMDD>; flag read only (no exposure) and one
//   non-metric `qa_probe` event, so the real experiment's data is never touched.
// Prints PASS/FAIL with timings and writes docs/proof/flagsmith/verify-live-<env>.json.
import { register } from 'node:module';
import { parseArgs } from 'node:util';

register('./ts-hooks.mjs', import.meta.url);
const { loadEnv, fail, isEnvLabel, envTarget, adminFromEnv, assertEnvironmentName, writeProofFile, table, sleep } = await import(
  './lib/common'
);
const { createGfClient } = await import('../src/flagsmith/client');
const { DEMO_IDENTITIES } = await import('../src/flagsmith/demoIdentities');
const { isPlayerIdentity } = await import('../src/flagsmith/identity');
const names = await import('../src/flagsmith/names');
const { createFlagsmithInstance } = await import('@flagsmith/flagsmith');

const { values } = parseArgs({
  options: {
    env: { type: 'string', default: 'development' },
    'confirm-prod': { type: 'boolean', default: false },
    timeout: { type: 'string', default: '180' },
  },
});
loadEnv();
const label = isEnvLabel(values.env) ? values.env : fail(`--env must be development | simulation | production (got '${values.env}')`);
if (label === 'production' && !values['confirm-prod']) {
  fail('production probes the live experiment env. Re-run with --confirm-prod (uses the single documented identity qa_probe_<date>).');
}
const timeoutMs = Number(values.timeout) * 1000;

interface Check {
  step: string;
  ok: boolean;
  ms: number;
  detail: string;
}
const checks: Check[] = [];
async function step<T>(name: string, fn: () => Promise<{ ok: boolean; detail: string; value?: T }>): Promise<T | undefined> {
  const t = Date.now();
  try {
    const r = await fn();
    checks.push({ step: name, ok: r.ok, ms: Date.now() - t, detail: r.detail });
    return r.value;
  } catch (err) {
    checks.push({ step: name, ok: false, ms: Date.now() - t, detail: String(err) });
    return undefined;
  }
}

const target = envTarget(label);
const admin = adminFromEnv();
const startedAt = new Date().toISOString();

await step('admin: key belongs to env', async () => {
  const id = await assertEnvironmentName(admin, target.envKey, label);
  return { ok: true, detail: `${label} (id ${id})` };
});

type Conn = { id: number; total_events_received: number; last_event_received_at: string | null };
async function warehouse(): Promise<Conn | null> {
  const res = await admin.listWarehouseConnections(target.envKey);
  const list = Array.isArray(res.json) ? (res.json as Conn[]) : [];
  return list[0] ?? null;
}
const before = await step<Conn>('admin: warehouse connection', async () => {
  const c = await warehouse();
  return c
    ? { ok: true, detail: `connection ${c.id}, total_events_received ${c.total_events_received}`, value: c }
    : { ok: false, detail: 'no warehouse connection' };
});

const sdk = createFlagsmithInstance();
let expectedEvents = 0;

if (label !== 'production') {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const gf = createGfClient({ sdk, envKey: target.envKey, envLabel: label, getStorage: () => storage, fetch: globalThis.fetch });

  await step('client: ensureIdentified (identify)', async () => {
    const variant = await gf.ensureIdentified({ device: 'fine' });
    const id = gf.getDebugState().identity;
    const loaded = sdk.identity === id && sdk.getAllFlags()[names.FLAG_END_SCREEN] !== undefined;
    return { ok: isPlayerIdentity(id) && loaded, detail: `${id} → ${variant}${loaded ? '' : ' (flags NOT loaded)'}` };
  });
  await step('client: recordExposure (getExperimentFlag)', async () => {
    const { inExperiment } = gf.recordExposure();
    return { ok: inExperiment, detail: inExperiment ? `enrolled in experiment ${target.experimentId}` : 'NOT enrolled: is the experiment running?' };
  });
  await step('client: track + flushEvents', async () => {
    gf.trackRunStarted(1);
    gf.trackRunFinished(100);
    gf.trackReplay();
    const queued = gf.getDebugState().queued;
    await gf.flush();
    expectedEvents = 1 + queued; // $flag_exposure + ours
    return { ok: queued === 3, detail: `$flag_exposure + ${queued} events (${names.EV_RUN_STARTED}, ${names.EV_RUN_FINISHED}, ${names.EV_REPLAY}) flushed` };
  });
} else {
  const d = new Date();
  const probe = `qa_probe_${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  await step('sdk: identify probe (no exposure)', async () => {
    await sdk.init({ environmentID: target.envKey, enableEvents: true, cacheFlags: false, fetch: globalThis.fetch });
    await sdk.identify(probe);
    const v = sdk.getValue(names.FLAG_END_SCREEN, { skipAnalytics: true });
    return { ok: v === names.VALUE_CONTROL || v === names.VALUE_NEAR_MISS, detail: `${probe} → ${String(v)}` };
  });
  await step(`sdk: track ${names.EV_QA_PROBE} + flushEvents`, async () => {
    sdk.trackEvent(names.EV_QA_PROBE);
    await sdk.flushEvents();
    expectedEvents = 1;
    return { ok: true, detail: `1 non-metric event flushed` };
  });
}

if (label === 'development') {
  await step('dev: ?as= demo identities bucket as documented', async () => {
    const out: string[] = [];
    let ok = true;
    for (const [key, demo] of Object.entries(DEMO_IDENTITIES)) {
      const probe = createFlagsmithInstance();
      await probe.init({ environmentID: target.envKey, cacheFlags: false, fetch: globalThis.fetch });
      await probe.identify(demo.identity);
      const v = probe.getValue(names.FLAG_END_SCREEN, { skipAnalytics: true });
      ok &&= v === demo.variant;
      out.push(`${key}=${demo.identity}→${String(v)}`);
    }
    return { ok, detail: out.join(', ') };
  });
}

await step('warehouse: events received', async () => {
  if (!before) return { ok: false, detail: 'no baseline' };
  const want = before.total_events_received + expectedEvents;
  const deadline = Date.now() + timeoutMs;
  let now = before;
  while (Date.now() < deadline) {
    await sleep(5000);
    now = (await warehouse()) ?? now;
    if (now.total_events_received >= want) {
      return { ok: true, detail: `total_events_received ${before.total_events_received} → ${now.total_events_received} (+${expectedEvents} expected)` };
    }
  }
  return { ok: false, detail: `still ${now.total_events_received} after ${timeoutMs / 1000}s (wanted ≥ ${want})` };
});

await step('warehouse: event names listed', async () => {
  if (!before) return { ok: false, detail: 'no connection' };
  const res = await admin.getWarehouseEvents(target.envKey, before.id);
  const list = (res.json as { events?: string[] } | null)?.events ?? [];
  const want = label === 'production' ? [names.EV_QA_PROBE] : ['$flag_exposure', names.EV_RUN_STARTED, names.EV_RUN_FINISHED, names.EV_REPLAY];
  const missing = want.filter((e) => !list.includes(e));
  return { ok: missing.length === 0, detail: missing.length ? `missing ${missing.join(', ')} (names can lag the counter)` : list.join(', ') };
});

const pass = checks.every((c) => c.ok);
console.log(`\nverify-live --env ${label}  (${startedAt})\n`);
table(checks.map((c) => ({ result: c.ok ? 'ok' : 'FAIL', step: c.step, ms: c.ms, detail: c.detail })));
const total = checks.reduce((s, c) => s + c.ms, 0);
console.log(`\n${pass ? 'PASS' : 'FAIL'}  (${(total / 1000).toFixed(1)} s)\n`);
const file = writeProofFile(`verify-live-${label}.json`, { env: label, startedAt, pass, checks });
console.log(`saved ${file}`);
process.exit(pass ? 0 : 1);
