// Shared helpers for the Flagsmith scripts. Node only. Imported dynamically after the ts-hooks
// register() call, like every project module in scripts/.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createAdmin, redact, redactPath, type Admin, type AdminCall } from '../../src/flagsmith/adminCore';
import type { EnvLabel } from '../../src/contracts/types';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const ENV_FILE = fileURLToPath(new URL('../../.env.local', import.meta.url));
export const PROOF_DIR = fileURLToPath(new URL('../../docs/proof/flagsmith/', import.meta.url));

/** Loads .env.local (values already in process.env win). */
export function loadEnv(): void {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
}

export function fail(message: string, code = 2): never {
  console.error(`\n✗ ${message}\n`);
  process.exit(code);
}

const SECRET_VARS = /KEY|SECRET|PASSCODE/;
/** Every secret value from the environment, for redaction. */
export function secrets(): string[] {
  return Object.entries(process.env)
    .filter(([k, v]) => SECRET_VARS.test(k) && typeof v === 'string' && v.length >= 8)
    .map(([, v]) => v as string);
}
export const scrub = (text: string) => redact(text, secrets());

export interface EnvTarget {
  label: EnvLabel;
  envKey: string;
  experimentId: number;
}

const VARS: Record<EnvLabel, { key: string; exp: string }> = {
  production: { key: 'FLAGSMITH_ENV_KEY_REAL', exp: 'FLAGSMITH_EXPERIMENT_ID_REAL' },
  simulation: { key: 'FLAGSMITH_ENV_KEY_SIM', exp: 'FLAGSMITH_EXPERIMENT_ID_SIM' },
  development: { key: 'FLAGSMITH_ENV_KEY_DEV', exp: 'FLAGSMITH_EXPERIMENT_ID_DEV' },
};

export function isEnvLabel(v: unknown): v is EnvLabel {
  return v === 'production' || v === 'simulation' || v === 'development';
}

export function envTarget(label: EnvLabel): EnvTarget {
  const { key, exp } = VARS[label];
  const envKey = process.env[key];
  const experimentId = Number(process.env[exp]);
  if (!envKey) fail(`${key} is not set (.env.local)`);
  if (!Number.isInteger(experimentId) || experimentId <= 0) fail(`${exp} is not set (.env.local)`);
  return { label, envKey, experimentId };
}

export function adminFromEnv(): Admin {
  const adminKey = process.env.FLAGSMITH_ADMIN_API_KEY;
  if (!adminKey) fail('FLAGSMITH_ADMIN_API_KEY is not set (.env.local)');
  return createAdmin({ apiUrl: process.env.FLAGSMITH_API_URL || 'https://api.flagsmith.com/api/v1/', adminKey });
}

/** The env key must belong to an environment with this exact name (guards a swapped key). */
export async function assertEnvironmentName(admin: Admin, envKey: string, expected: EnvLabel): Promise<number> {
  const res = await admin.getEnvironment(envKey);
  const env = res.json as { id?: number; name?: string } | null;
  if (!res.ok || !env) fail(`GET ${redactPath(res.path)} → ${res.status}: cannot confirm which environment this key belongs to`);
  if (env.name !== expected) fail(`the key for '${expected}' belongs to environment '${env.name}' (id ${env.id}). Refusing.`);
  return env.id ?? 0;
}

/** Saves an upstream call to docs/proof/flagsmith/api/<name>.redacted.json with every secret scrubbed. */
export function saveProof(name: string, up: AdminCall, requestBody?: unknown): string {
  const dir = PROOF_DIR + 'api/';
  mkdirSync(dir, { recursive: true });
  const file = `${dir}${name}.redacted.json`;
  const doc = { method: up.method, path: redactPath(up.path), status: up.status, ms: up.ms, ...(requestBody === undefined ? {} : { requestBody }), body: up.json ?? up.text };
  writeFileSync(file, scrub(JSON.stringify(doc, null, 2)) + '\n');
  return file;
}

export function writeProofFile(relative: string, data: unknown): string {
  const file = PROOF_DIR + relative;
  writeFileSync(file, scrub(JSON.stringify(data, null, 2)) + '\n');
  return file;
}

export function table(rows: Record<string, string | number>[]): void {
  if (rows.length === 0) return;
  const cols = Object.keys(rows[0]);
  const width = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c]).length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(width[i])).join('  ');
  console.log(line(cols));
  console.log(line(width.map((w) => '-'.repeat(w))));
  for (const r of rows) console.log(line(cols.map((c) => String(r[c]))));
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Deterministic PRNG (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
