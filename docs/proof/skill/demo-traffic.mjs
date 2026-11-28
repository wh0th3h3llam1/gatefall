// SIMULATED traffic for the Track 04 skill demo. DEVELOPMENT environment + throwaway feature ONLY.
//
//   node docs/proof/skill/demo-traffic.mjs --exp <id> [--players 240] [--pc 0.20] [--pv 0.45] [--seed 1]
//
// Each scripted identity skilldemo_<seed>_<i>: getExperimentFlag('skill_demo_cta') (records the
// $flag_exposure) -> with p(arm) a `skill_demo_signup` conversion. Labelled simulated; not users.
// Refuses unless the key is FLAGSMITH_ENV_KEY_DEV and the SDK evaluates under experiment --exp.
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { Flagsmith } from '@flagsmith/nodejs';

const FEATURE = 'skill_demo_cta';
const EVENT = 'skill_demo_signup';
const { values } = parseArgs({
  options: {
    exp: { type: 'string' },
    players: { type: 'string', default: '240' },
    pc: { type: 'string', default: '0.20' },
    pv: { type: 'string', default: '0.45' },
    seed: { type: 'string', default: '1' },
  },
});
const fail = (m) => { console.error(`demo-traffic: ${m}`); process.exit(2); };

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')]),
);
const key = env.FLAGSMITH_ENV_KEY_DEV;
if (!key) fail('FLAGSMITH_ENV_KEY_DEV missing in .env.local');
if ([env.FLAGSMITH_ENV_KEY_REAL, env.FLAGSMITH_ENV_KEY_SIM].includes(key)) fail('dev key equals a prod/sim key. Refusing.');
const exp = Number(values.exp);
if (!Number.isInteger(exp) || [545, 544, 698].includes(exp)) fail('--exp must be the NEW demo experiment id');
const players = Number(values.players), pc = Number(values.pc), pv = Number(values.pv), seed = Number(values.seed);
if (!(players >= 1 && players <= 400)) fail('--players 1..400');

// deterministic per-identity stream (mulberry32)
const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const fs = new Flagsmith({ environmentKey: key, enableEvents: true, requestTimeoutSeconds: 15, retries: 2 });
const pre = (await fs.getIdentityFlags(`skilldemo_${seed}_preflight`)).getFlag(FEATURE);
if (pre.experiment?.id !== exp) { await fs.close(); fail(`SDK evaluates ${FEATURE} under experiment ${pre.experiment?.id ?? 'none'}, expected ${exp}`); }

const stats = { control: { n: 0, conv: 0 }, variant: { n: 0, conv: 0 } };
let notEnrolled = 0, errors = 0, next = 0;
const one = async (i) => {
  const id = `skilldemo_${seed}_${i}`; const r = rng(seed * 100_003 + i);
  try {
    const f = await fs.getExperimentFlag(FEATURE, id);
    if (f.experiment?.inExperiment !== true) { notEnrolled++; return; }
    const arm = f.value === 'try_free' ? 'variant' : 'control';
    stats[arm].n++;
    if (r() < (arm === 'variant' ? pv : pc)) { fs.trackEvent(EVENT, { identifier: id }); stats[arm].conv++; }
  } catch (e) { errors++; console.warn(`${id}: ${e}`); }
};
await Promise.all(Array.from({ length: 8 }, async () => { while (next < players) await one(next++); }));
await fs.close();

const out = { label: 'SIMULATED', env: 'development', feature: FEATURE, event: EVENT, experiment: exp, at: new Date().toISOString(),
  args: { players, pc, pv, seed }, stats, notEnrolled, errors };
writeFileSync(`docs/proof/skill/traffic-seed${seed}.json`, JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out));
process.exit(errors ? 1 : 0);
