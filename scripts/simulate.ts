// SIMULATED traffic for the labelled Simulation environment ONLY (contracts §7). Never real players.
//
//   npm run sim                                    400 players, pControl 0.30, pVariant 0.42, seed 7
//   npm run sim -- --players 40 --seed 8 --dry-run
//
// Each scripted identity sim_<seed>_<i>: getExperimentFlag (records the $flag_exposure, as the browser
// does at the first end screen) → run_started, run_finished(score) → with p(arm) a `replay` plus a
// second run. Concurrency 8; close() flushes the event buffer at the end.
// Same seed = same identities. Re-using a seed in the same experiment adds counts, so use a new seed
// per run, or reset first (npm run reset:sim).
//
// Refuses to run unless --env simulation is passed AND the key provably belongs to the simulation
// environment and its running experiment (admin env-name check + a no-exposure evaluation).
import { register } from 'node:module';
import { parseArgs } from 'node:util';

register('./ts-hooks.mjs', import.meta.url);
const lib = await import('./lib/common');
const { loadEnv, envTarget, adminFromEnv, assertEnvironmentName, table, rng, writeProofFile } = lib;
const fail: (message: string) => never = lib.fail;
const names = await import('../src/flagsmith/names');
const { Flagsmith } = await import('@flagsmith/nodejs');

const { values } = parseArgs({
  options: {
    env: { type: 'string' },
    players: { type: 'string', default: '400' },
    pControl: { type: 'string', default: '0.30' },
    pVariant: { type: 'string', default: '0.42' },
    seed: { type: 'string', default: '7' },
    concurrency: { type: 'string', default: '8' },
    'dry-run': { type: 'boolean', default: false },
  },
});

// ---- guard 1: the flag ------------------------------------------------------------------------
if (values.env !== 'simulation') fail(`simulate.ts only runs against --env simulation (got '${String(values.env)}'). Refusing.`);
loadEnv();

const players = Number(values.players);
const pControl = Number(values.pControl);
const pVariant = Number(values.pVariant);
const seed = Number(values.seed);
const concurrency = Number(values.concurrency);
if (!Number.isInteger(players) || players < 1 || players > 450) fail('--players must be 1..450 (event budget: ≤ 2,000 per run)');
if (!(pControl >= 0 && pControl <= 1 && pVariant >= 0 && pVariant <= 1)) fail('--pControl/--pVariant must be in 0..1');
if (!Number.isInteger(seed) || seed < 0) fail('--seed must be a non-negative integer');
if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16) fail('--concurrency must be 1..16');

// ---- guard 2: the key -------------------------------------------------------------------------
const target = envTarget('simulation');
const serverKey = process.env.FLAGSMITH_SERVER_KEY_SIM;
if (serverKey && !serverKey.startsWith('ser.')) fail('FLAGSMITH_SERVER_KEY_SIM must be a server-side key (ser.…)');
const sdkKey = serverKey || target.envKey; // client key works too (remote evaluation)
const forbidden = [process.env.FLAGSMITH_ENV_KEY_REAL, process.env.FLAGSMITH_ENV_KEY_DEV].filter(Boolean);
if (forbidden.includes(sdkKey) || forbidden.includes(target.envKey)) fail('the simulation key equals the production or development key. Refusing.');
if (target.experimentId === Number(process.env.FLAGSMITH_EXPERIMENT_ID_REAL)) fail('FLAGSMITH_EXPERIMENT_ID_SIM equals the production experiment id. Refusing.');

// ---- guard 3: the environment, checked upstream -----------------------------------------------
const admin = adminFromEnv();
const envId = await assertEnvironmentName(admin, target.envKey, 'simulation');

const fs = new Flagsmith({ environmentKey: sdkKey, enableEvents: true, requestTimeoutSeconds: 15, retries: 2 });
type Experimental = { experiment?: { id: number; inExperiment: boolean }; value: unknown };

// ---- guard 4: the SDK key evaluates under the simulation experiment (no exposure recorded) -----
const pre = (await fs.getIdentityFlags(`sim_${seed}_preflight`)).getFlag(names.FLAG_END_SCREEN) as unknown as Experimental;
if (pre.experiment?.id !== target.experimentId) {
  await fs.close();
  fail(`the SDK key evaluates under experiment ${pre.experiment?.id ?? 'none'}, expected the simulation experiment ${target.experimentId}. Is it running?`);
}

console.log(`\nSIMULATED traffic → simulation env ${envId}, experiment ${target.experimentId}`);
console.log(`players ${players} · pControl ${pControl} · pVariant ${pVariant} · seed ${seed} · concurrency ${concurrency} · key ${serverKey ? 'server' : 'client'}`);
if (values['dry-run']) {
  await fs.close();
  console.log('\nDry run: all guards passed, nothing sent.\n');
  process.exit(0);
}

type Arm = 'control' | 'near_miss';
const stats: Record<Arm, { identities: number; replayed: number }> = {
  control: { identities: 0, replayed: 0 },
  near_miss: { identities: 0, replayed: 0 },
};
let notEnrolled = 0;
let errors = 0;
let events = 0;
const started = Date.now();

async function simulatePlayer(i: number) {
  const identifier = `sim_${seed}_${i}`;
  const rand = rng(seed * 100_003 + i); // per-player stream: deterministic despite concurrency
  try {
    const flag = (await fs.getExperimentFlag(names.FLAG_END_SCREEN, identifier)) as unknown as Experimental;
    if (flag.experiment?.inExperiment !== true) {
      notEnrolled++;
      return;
    }
    events++; // $flag_exposure
    const arm: Arm = flag.value === names.VALUE_NEAR_MISS ? 'near_miss' : 'control';
    stats[arm].identities++;
    const run = (runIndex: number) => {
      fs.trackEvent(names.EV_RUN_STARTED, { identifier, value: runIndex });
      fs.trackEvent(names.EV_RUN_FINISHED, { identifier, value: 40 + Math.floor(rand() * 160) });
      events += 2;
    };
    run(1);
    if (rand() < (arm === 'near_miss' ? pVariant : pControl)) {
      fs.trackEvent(names.EV_REPLAY, { identifier });
      events++;
      stats[arm].replayed++;
      run(2);
    }
  } catch (err) {
    errors++;
    console.warn(`  ${identifier}: ${String(err)}`);
  }
}

let next = 0;
await Promise.all(
  Array.from({ length: concurrency }, async () => {
    while (next < players) await simulatePlayer(next++);
  }),
);
await fs.close(); // flushes buffered events

const rows = (['control', 'near_miss'] as const).map((arm) => ({
  arm: arm === 'control' ? `control (${names.VALUE_CONTROL})` : names.VALUE_NEAR_MISS,
  identities: stats[arm].identities,
  replayed: stats[arm].replayed,
  rate: stats[arm].identities ? `${((100 * stats[arm].replayed) / stats[arm].identities).toFixed(1)}%` : '—',
  target: `${(100 * (arm === 'control' ? pControl : pVariant)).toFixed(0)}%`,
}));
console.log('');
table(rows);
console.log(`\n${events} events sent in ${((Date.now() - started) / 1000).toFixed(1)} s · not enrolled ${notEnrolled} · errors ${errors}`);
console.log('Results recompute after POST results/refresh/ (at most every 5 min).\n');
writeProofFile(`simulate-${seed}.json`, {
  label: 'SIMULATED',
  env: 'simulation',
  experimentId: target.experimentId,
  at: new Date().toISOString(),
  args: { players, pControl, pVariant, seed, concurrency },
  rows,
  events,
  notEnrolled,
  errors,
});
process.exit(errors > 0 ? 1 : 0);
