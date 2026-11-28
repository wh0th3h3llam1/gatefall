// M7: creates the project features that make the app controllable from Flagsmith (all environments).
// Idempotent: a feature that already exists is reported and left alone. Never touches `end_screen`.
//
//   node --experimental-strip-types scripts/create-remote-flags.ts          plan only
//   node --experimental-strip-types scripts/create-remote-flags.ts --yes    create
//
// Each create is saved to docs/proof/flagsmith/api/feature-<name>.redacted.json.
import { register } from 'node:module';
import { parseArgs } from 'node:util';

register('./ts-hooks.mjs', import.meta.url);
const lib = await import('./lib/common');
const { loadEnv, adminFromEnv, saveProof, table } = lib;
const fail: (message: string) => never = lib.fail;
const names = await import('../src/flagsmith/names');

const { values } = parseArgs({ options: { yes: { type: 'boolean', default: false } } });
loadEnv();
const projectId = Number(process.env.FLAGSMITH_PROJECT_ID);
if (!Number.isInteger(projectId) || projectId <= 0) fail('FLAGSMITH_PROJECT_ID is not set (.env.local)');
const admin = adminFromEnv();

const FEATURES = [
  {
    name: names.FLAG_DEMO_MODE,
    type: 'STANDARD',
    default_enabled: true,
    description: 'GATEFALL: shows or hides the Run the demo button. Flag only, no value.',
  },
  {
    name: names.FLAG_SITE_BANNER,
    type: 'STANDARD',
    default_enabled: false,
    initial_value: '',
    description: 'GATEFALL: remote-config notice at the top of the page. Shown when enabled and the value is not empty.',
  },
  {
    name: names.FLAG_DEMO_SPEED,
    type: 'STANDARD',
    default_enabled: true,
    initial_value: '1',
    description: 'GATEFALL: marble speed multiplier for the demo only (clamped 0.5 to 3). Never affects real runs.',
  },
];
if (FEATURES.some((f) => f.name === names.FLAG_END_SCREEN)) fail('refusing to touch end_screen');

const rows: Record<string, string | number>[] = [];
for (const f of FEATURES) {
  const existing = await admin.request('GET', `/projects/${projectId}/features/?search=${encodeURIComponent(f.name)}`);
  const list = (existing.json as { results?: { id: number; name: string }[] } | null)?.results ?? [];
  const hit = list.find((x) => x.name === f.name);
  if (hit) {
    rows.push({ feature: f.name, action: 'exists', status: existing.status, id: hit.id });
    continue;
  }
  if (!values.yes) {
    rows.push({ feature: f.name, action: 'would create', status: '-', id: '-' });
    continue;
  }
  const res = await admin.request('POST', `/projects/${projectId}/features/`, f);
  saveProof(`feature-${f.name}`, res, f);
  const id = (res.json as { id?: number } | null)?.id ?? '-';
  rows.push({ feature: f.name, action: res.ok ? 'created' : 'FAILED', status: res.status, id });
}
table(rows);
if (!values.yes) console.log('\nDry run. Re-run with --yes to create.');
process.exit(rows.some((r) => r.action === 'FAILED') ? 1 : 0);
