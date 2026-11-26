// Reset a rehearsal experiment: complete the current one with `disable` (if it is still open), create an
// identical one, start it, and print (or write) the new id. Then optionally re-seed it with simulate.ts.
//
//   npm run reset:sim                          plan only (dry run)
//   npm run reset:sim -- --yes --write-env     do it, and update FLAGSMITH_EXPERIMENT_ID_SIM in .env.local
//   npm run reset:sim -- --yes --write-env --then-sim [simulate.ts flags…]
//   node --experimental-strip-types scripts/reset-sim.ts --env development --yes --write-env
//
// simulation and development only (contracts §7: dev "may be completed and recreated freely").
// Production is refused outright: prod is completed exactly once, on camera, from the Lab.
// Every call is saved to docs/proof/flagsmith/api/reset-<env>-<time>-*.redacted.json.
import { register } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

register('./ts-hooks.mjs', import.meta.url);
const lib = await import('./lib/common');
const { loadEnv, envTarget, adminFromEnv, assertEnvironmentName, saveProof, ENV_FILE, ROOT } = lib;
const fail: (message: string) => never = lib.fail; // annotated so `if (!x) fail()` narrows
const { mapExperiment } = await import('../src/flagsmith/mapResults');
const { VALUE_CONTROL, VARIANT_KEY_NEAR_MISS } = await import('../src/flagsmith/names');

const { values, positionals } = parseArgs({
  allowPositionals: true,
  strict: false,
  options: {
    env: { type: 'string' },
    yes: { type: 'boolean', default: false },
    'write-env': { type: 'boolean', default: false },
    'then-sim': { type: 'boolean', default: false },
  },
});
loadEnv();
const label = values.env === 'simulation' || values.env === 'development' ? values.env : null;
if (!label) fail(`--env must be simulation or development (got '${String(values.env)}'). Production is never reset by script.`);
if (values['then-sim'] && label !== 'simulation') fail('--then-sim only applies to --env simulation');

const target = envTarget(label);
const admin = adminFromEnv();
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const proof = (step: string) => `reset-${label}-${stamp}-${step}`;
const idVar = label === 'simulation' ? 'FLAGSMITH_EXPERIMENT_ID_SIM' : 'FLAGSMITH_EXPERIMENT_ID_DEV';

await assertEnvironmentName(admin, target.envKey, label);

interface FsExperiment {
  id: number;
  feature: { id: number; multivariate_options?: { id: number; key: string }[] } | number;
  name: string;
  hypothesis: string;
  status: string;
  metrics: { metric: number; expected_direction: string }[];
  /** null once the experiment is completed */
  experiment_rollout: {
    enabled: boolean;
    rollout_percentage: number;
    feature_state_value: unknown;
    multivariate_feature_state_values: unknown[];
  } | null;
}

const current = await admin.getExperiment(target.envKey, target.experimentId);
const old = current.json as FsExperiment | null;
if (!current.ok || !old) fail(`GET experiment ${target.experimentId} → ${current.status}`);

// A completed experiment reports experiment_rollout: null, so rebuild the contract's design (§6:
// 100% rollout, 50/50, control = the flag's own value) from the feature's near_miss option.
const nearMissOption =
  typeof old.feature === 'number' ? undefined : old.feature.multivariate_options?.find((o) => o.key === VARIANT_KEY_NEAR_MISS)?.id;
const rollout = old.experiment_rollout ?? {
  enabled: true,
  rollout_percentage: 100,
  feature_state_value: { type: 'string', value: VALUE_CONTROL },
  multivariate_feature_state_values: nearMissOption
    ? [{ multivariate_feature_option: nearMissOption, percentage_allocation: 50 }]
    : fail(`feature has no mv option with key '${VARIANT_KEY_NEAR_MISS}'`),
};
const createBody = {
  feature: typeof old.feature === 'number' ? old.feature : old.feature.id,
  name: old.name,
  hypothesis: old.hypothesis,
  metrics: old.metrics.map((m) => ({ metric: m.metric, expected_direction: m.expected_direction })),
  experiment_rollout: {
    enabled: rollout.enabled,
    rollout_percentage: rollout.rollout_percentage,
    feature_state_value: rollout.feature_state_value,
    multivariate_feature_state_values: rollout.multivariate_feature_state_values,
  },
};
const open = old.status !== 'completed';

console.log(`\nreset --env ${label}`);
console.log(`  current experiment ${old.id} "${old.name}" status=${old.status}`);
console.log(`  1. ${open ? `POST complete { rollout_decision: 'disable' }` : 'already completed, skip complete'}`);
console.log(`  2. POST experiments/ (same feature, hypothesis, ${createBody.metrics.length} metrics, rollout${old.experiment_rollout ? '' : ' rebuilt from contracts §6'})`);
console.log(`     ${JSON.stringify(createBody.experiment_rollout)}`);
console.log(`  3. POST start/`);
console.log(`  4. ${values['write-env'] ? `write ${idVar}=<new id> to .env.local` : `print the new id (set ${idVar} yourself)`}`);
if (!values.yes) {
  console.log('\nDry run. Re-run with --yes to do it.\n');
  process.exit(0);
}

if (open) {
  const body = { rollout_decision: 'disable' as const };
  const done = await admin.completeExperiment(target.envKey, old.id, body);
  saveProof(proof('1-complete'), done, body);
  if (!done.ok) fail(`complete ${old.id} → ${done.status} ${done.text.slice(0, 300)}`);
  console.log(`✓ completed ${old.id} (disable)`);
}

const created = await admin.createExperiment(target.envKey, createBody);
saveProof(proof('2-create'), created, createBody);
const fresh = mapExperiment(created.json);
if (!created.ok || !fresh) fail(`create → ${created.status} ${created.text.slice(0, 300)}`);
console.log(`✓ created ${fresh.id}`);

const started = await admin.startExperiment(target.envKey, fresh.id);
saveProof(proof('3-start'), started);
if (!started.ok) fail(`start ${fresh.id} → ${started.status} ${started.text.slice(0, 300)}`);
console.log(`✓ started ${fresh.id} (${mapExperiment(started.json)?.status})`);

if (values['write-env']) {
  const text = readFileSync(ENV_FILE, 'utf8');
  const line = new RegExp(`^${idVar}=.*$`, 'm');
  writeFileSync(ENV_FILE, line.test(text) ? text.replace(line, `${idVar}=${fresh.id}`) : `${text.trimEnd()}\n${idVar}=${fresh.id}\n`);
  console.log(`✓ .env.local ${idVar}=${fresh.id}`);
}
console.log(`\nNew ${label} experiment: ${fresh.id}. Update ${idVar} in every worktree's .env.local and in Vercel.`);
if (label === 'development') console.log('Bucketing may change: run scripts/find-demo-identities.ts, then verify:live.');

if (values['then-sim']) {
  const r = spawnSync(process.execPath, ['--experimental-strip-types', 'scripts/simulate.ts', '--env', 'simulation', ...positionals], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, FLAGSMITH_EXPERIMENT_ID_SIM: String(fresh.id) },
  });
  process.exit(r.status ?? 1);
}
