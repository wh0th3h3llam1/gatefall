// No secret reaches the client bundle or the repo (04 Acceptance, 05 Acceptance, contracts §11.5).
// Runs on any build. Reports secret NAMES only, never values.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { findSecrets, qaEnv } from '../support/env';

const ROOT = path.resolve(__dirname, '..', '..');
const STATIC = path.join(ROOT, '.next', 'static');

function* walk(dir: string): Generator<string> {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) yield* walk(p);
    else yield p;
  }
}

test('client bundle (.next/static) has no admin key, server/env keys, passcode or cookie secret', async () => {
  test.skip(!existsSync(STATIC), 'No .next/static: the web server build did not run.');
  test.skip(qaEnv().secrets.length === 0, 'No secrets configured to look for.');
  const hits: string[] = [];
  let files = 0;
  for (const file of walk(STATIC)) {
    if (!/\.(js|css|html|json|txt|map)$/.test(file)) continue;
    files++;
    const names = findSecrets(readFileSync(file, 'utf8'));
    if (names.length) hits.push(`${path.relative(ROOT, file)}: ${names.join(', ')}`);
  }
  expect(files, 'scanned some client files').toBeGreaterThan(0);
  expect(hits).toEqual([]);
});

test('client bundle has no "Api-Key " header literal (04 Tests: grep -r "Api-Key" .next/static)', async () => {
  test.skip(!existsSync(STATIC), 'No .next/static: the web server build did not run.');
  const hits: string[] = [];
  for (const file of walk(STATIC)) {
    if (/\.(js|html|txt)$/.test(file) && readFileSync(file, 'utf8').includes('Api-Key')) hits.push(path.relative(ROOT, file));
  }
  expect(hits).toEqual([]);
});

test('no secret value is in any tracked file (git ls-files)', async () => {
  test.skip(qaEnv().secrets.length === 0, 'No secrets configured to look for.');
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' }).split('\0').filter(Boolean);
  const hits: string[] = [];
  for (const rel of files) {
    const abs = path.join(ROOT, rel);
    if (!existsSync(abs) || statSync(abs).size > 5_000_000) continue;
    const names = findSecrets(readFileSync(abs, 'utf8'));
    if (names.length) hits.push(`${rel}: ${names.join(', ')}`);
  }
  expect(hits).toEqual([]);
});
