// QA environment for the Playwright web server. Owner: Agent E.
//
// Rule (contracts §7): tests only ever talk to the Flagsmith DEVELOPMENT environment.
// The test server is built and started with:
//   - NEXT_PUBLIC_GF_ENV_LABEL=development
//   - NEXT_PUBLIC_FLAGSMITH_ENV_KEY = the development env key (FLAGSMITH_ENV_KEY_DEV)
//   - the "real" source redirected to the development experiment, so no test can read,
//     refresh or complete the production experiment, even by mistake
//   - a derived operator passcode and cookie secret (test values, never the presenter's)
// Values are read from `.env.test.local` if present, else `.env.local` (both gitignored).
// process.env wins over .env files in Next (docs: environment-variables.md "Load Order").
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

export const QA_PORT = Number(process.env.GF_QA_PORT ?? 3304);
export const QA_BASE_URL = `http://localhost:${QA_PORT}`;

const ROOT = path.resolve(__dirname, '..', '..');

function parseDotenv(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    let v = m[2];
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    out[m[1]] = v;
  }
  return out;
}

function loadSourceEnv(): { file: string | null; vars: Record<string, string> } {
  for (const name of ['.env.test.local', '.env.local']) {
    const file = path.join(ROOT, name);
    if (existsSync(file)) return { file: name, vars: parseDotenv(file) };
  }
  return { file: null, vars: {} };
}

const derive = (secret: string, label: string) =>
  createHash('sha256').update(`gatefall-qa:${label}:${secret}`).digest('hex');

export interface QaEnv {
  /** Which file the values came from (null: none, API suites skip). */
  sourceFile: string | null;
  /** Env passed to `npm run build && npm run start` (merged over process.env by Playwright). */
  serverEnv: Record<string, string>;
  /** True when a development key is configured, so Flagsmith network tests can run. */
  hasDevKey: boolean;
  /** Derived operator passcode for the test server (not the presenter's passcode). */
  operatorPasscode: string | null;
  /** Secret strings that must never appear in client JS, API responses or committed files. */
  secrets: { name: string; value: string }[];
  /** The development env key (public by design). Used to assert every Flagsmith call targets dev. */
  devEnvKey: string | null;
  /** True only when the server's "real" source is the dev key AND FLAGSMITH_EXPERIMENT_ID_DEV. */
  shipTargetsDev: boolean;
}

let cached: QaEnv | null = null;

export function qaEnv(): QaEnv {
  if (cached) return cached;
  const { file, vars } = loadSourceEnv();
  const dev = vars.FLAGSMITH_ENV_KEY_DEV || '';
  const realKey = vars.FLAGSMITH_ENV_KEY_REAL || '';

  const serverEnv: Record<string, string> = { ...vars };
  serverEnv.NEXT_PUBLIC_GF_ENV_LABEL = 'development';
  serverEnv.NEXT_PUBLIC_SITE_URL = QA_BASE_URL;
  serverEnv.NEXT_TELEMETRY_DISABLED = '1';
  if (dev) {
    serverEnv.NEXT_PUBLIC_FLAGSMITH_ENV_KEY = dev;
    // "real" source → development experiment, so the test server can never touch production.
    serverEnv.FLAGSMITH_ENV_KEY_REAL = dev;
    if (vars.FLAGSMITH_EXPERIMENT_ID_DEV) serverEnv.FLAGSMITH_EXPERIMENT_ID_REAL = vars.FLAGSMITH_EXPERIMENT_ID_DEV;
  } else {
    // No dev key: build with no Flagsmith key at all rather than whatever the file had.
    serverEnv.NEXT_PUBLIC_FLAGSMITH_ENV_KEY = '';
  }

  // The QA server always gets its own operator values (64-char cookie secret ≥ 32 as operator.ts needs).
  // Seed: the operator values if set, else the admin key, so the result is secret and stable across
  // runs (a reused server keeps working) but never equals the presenter's passcode.
  let operatorPasscode: string | null = null;
  const opSeed = vars.OPERATOR_COOKIE_SECRET || vars.OPERATOR_PASSCODE || vars.FLAGSMITH_ADMIN_API_KEY || '';
  if (opSeed) {
    const seed = `${vars.OPERATOR_COOKIE_SECRET ?? ''}|${vars.OPERATOR_PASSCODE ?? ''}|${vars.OPERATOR_COOKIE_SECRET || vars.OPERATOR_PASSCODE ? '' : opSeed}`;
    operatorPasscode = `qa-${derive(seed, 'passcode').slice(0, 20)}`;
    serverEnv.OPERATOR_PASSCODE = operatorPasscode;
    serverEnv.OPERATOR_COOKIE_SECRET = derive(seed, 'cookie');
  }

  // Hard guards: refuse to start a QA server that could reach production.
  if (serverEnv.NEXT_PUBLIC_FLAGSMITH_ENV_KEY && realKey && serverEnv.NEXT_PUBLIC_FLAGSMITH_ENV_KEY === realKey) {
    throw new Error('QA guard: the browser key equals the production env key. Tests run against development only.');
  }
  if (realKey && serverEnv.FLAGSMITH_ENV_KEY_REAL === realKey) {
    throw new Error('QA guard: the "real" source still points at production. Set FLAGSMITH_ENV_KEY_DEV.');
  }

  const secretNames = [
    'FLAGSMITH_ADMIN_API_KEY',
    'FLAGSMITH_ENV_KEY_REAL',
    'FLAGSMITH_ENV_KEY_SIM',
    'FLAGSMITH_SERVER_KEY_SIM',
    'OPERATOR_PASSCODE',
    'OPERATOR_COOKIE_SECRET',
  ];
  const secrets: QaEnv['secrets'] = [];
  for (const name of secretNames) {
    // Both the original values and the derived QA values are secret.
    for (const value of new Set([vars[name], serverEnv[name]])) {
      if (value && value.length >= 8 && value !== dev) secrets.push({ name, value });
    }
  }

  const devExp = vars.FLAGSMITH_EXPERIMENT_ID_DEV || '';
  const shipTargetsDev =
    Boolean(dev && devExp) &&
    serverEnv.FLAGSMITH_ENV_KEY_REAL === dev &&
    serverEnv.FLAGSMITH_EXPERIMENT_ID_REAL === devExp &&
    devExp !== vars.FLAGSMITH_EXPERIMENT_ID_SIM &&
    devExp !== (realKey ? vars.FLAGSMITH_EXPERIMENT_ID_REAL : '\u0000');

  cached = {
    sourceFile: file,
    serverEnv,
    hasDevKey: Boolean(dev),
    operatorPasscode,
    secrets,
    devEnvKey: dev || null,
    shipTargetsDev,
  };
  return cached;
}

/** Replace every known secret (and the dev key) in a string. For proof files and logs. */
export function redact(text: string): string {
  const env = qaEnv();
  let out = text;
  for (const s of env.secrets) out = out.split(s.value).join('***');
  if (env.devEnvKey) out = out.split(env.devEnvKey).join('***');
  return out;
}

/** Names of secrets found in `text` (never the values). */
export function findSecrets(text: string): string[] {
  return qaEnv()
    .secrets.filter((s) => text.includes(s.value))
    .map((s) => s.name);
}
