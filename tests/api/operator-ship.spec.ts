// Operator cookie and Ship (01 §9, 04 "Tests" + "Acceptance"). Serial: the passcode rate limit is
// per IP and in memory, so order matters (right passcode before the lockout test).
import { expect, test } from '@playwright/test';
import { ShipResultSchema } from '../../src/contracts/api';
import { findSecrets, qaEnv } from '../support/env';
import { ready, shipBlocked, waiting } from '../support/features';

// Every /api/lab/ship call below is rejected by the route before any upstream call (cookie, origin,
// body checks run first: app/api/lab/ship/route.ts), except the opt-in completing test.
test.describe.configure({ mode: 'serial' });

test.beforeEach(() => {
  test.fixme(!ready('api'), waiting('api'));
  test.skip(!qaEnv().operatorPasscode, 'No OPERATOR_* or admin key in .env.local to derive a test passcode.');
});

let opCookie: string | null = null;

test('state-changing routes reject a cross-origin POST with 403', async ({ request }) => {
  const evil = { origin: 'https://evil.example' };
  const op = await request.post('/api/lab/operator', { data: { passcode: 'x' }, headers: evil });
  expect(op.status(), 'operator').toBe(403);
  const ref = await request.post('/api/lab/refresh?source=real', { headers: evil });
  expect(ref.status(), 'refresh').toBe(403);
  const ship = await request.post('/api/lab/ship?source=real', { data: { decision: 'variant', confirm: 'SHIP' }, headers: evil });
  expect(ship.status(), 'ship').toBe(403);
  expect(ShipResultSchema.parse(await ship.json()).ok).toBe(false);
});

test('POST /api/lab/ship without the gf_op cookie → 401 NOT_OPERATOR', async ({ request }) => {
  const res = await request.post('/api/lab/ship?source=real', {
    data: { decision: 'variant', confirm: 'SHIP' },
    headers: { cookie: '' },
  });
  expect(res.status()).toBe(401);
  const body = ShipResultSchema.parse(await res.json());
  expect(body.ok).toBe(false);
  expect(body.error?.code).toBe('NOT_OPERATOR');
});

test('POST /api/lab/operator wrong passcode → 401, no cookie', async ({ request }) => {
  const res = await request.post('/api/lab/operator', { data: { passcode: 'definitely-wrong' } });
  test.skip(res.status() === 429, 'Rate-limit window from an earlier run on this server is still open (10 min).');
  expect(res.status()).toBe(401);
  expect(res.headers()['set-cookie'] ?? '').not.toMatch(/gf_op=/);
});

test('POST /api/lab/operator right passcode → ok + httpOnly SameSite=Strict 4 h cookie', async ({ request }) => {
  const res = await request.post('/api/lab/operator', { data: { passcode: qaEnv().operatorPasscode } });
  expect(res.status()).toBe(200);
  const text = await res.text();
  expect(findSecrets(text)).toEqual([]);
  expect(JSON.parse(text)).toEqual(expect.objectContaining({ ok: true }));
  const setCookie = res.headers()['set-cookie'] ?? '';
  expect(setCookie).toMatch(/gf_op=/);
  expect(setCookie).toMatch(/HttpOnly/i);
  expect(setCookie).toMatch(/SameSite=Strict/i);
  const maxAge = Number(/Max-Age=(\d+)/i.exec(setCookie)?.[1] ?? NaN);
  if (!Number.isNaN(maxAge)) expect(maxAge).toBeLessThanOrEqual(4 * 3600);
  opCookie = /gf_op=[^;]+/.exec(setCookie)?.[0] ?? null;
});

test('POST /api/lab/ship with the cookie but confirm !== "SHIP" → rejected, nothing shipped', async ({ request }) => {
  test.skip(!opCookie, 'needs the cookie from the previous test');
  const res = await request.post('/api/lab/ship?source=real', {
    data: { decision: 'variant', confirm: 'ship' },
    headers: { cookie: opCookie! },
  });
  expect(res.status()).toBeGreaterThanOrEqual(400);
  expect(res.status()).toBeLessThan(500);
});

test('Ship with the cookie (development experiment) → 200, then repeat → 409 ALREADY_COMPLETED', async ({ request }) => {
  // Only ever against FLAGSMITH_EXPERIMENT_ID_DEV (the QA server maps "real" to it), and only on opt-in.
  const blocked = shipBlocked(qaEnv().shipTargetsDev);
  test.fixme(blocked !== null, blocked ?? '');
  test.skip(!opCookie, 'needs the cookie from the previous test');
  const res = await request.post('/api/lab/ship?source=real', {
    data: { decision: 'variant', confirm: 'SHIP' },
    headers: { cookie: opCookie! },
  });
  expect(res.status()).toBe(200);
  const body = ShipResultSchema.parse(await res.json());
  expect(body.ok).toBe(true);
  expect(body.upstream.path).toMatch(/\/environments\/\*{3}\/experiments\/\d+\/complete\//);
  expect(body.upstream.requestBody).toEqual(expect.objectContaining({ rollout_decision: 'variant' }));
  expect(body.upstream.requestBody).toHaveProperty('rollout_variant');

  const again = await request.post('/api/lab/ship?source=real', {
    data: { decision: 'variant', confirm: 'SHIP' },
    headers: { cookie: opCookie! },
  });
  expect(again.status()).toBe(409);
  expect(ShipResultSchema.parse(await again.json()).error?.code).toBe('ALREADY_COMPLETED');
});

test('wrong passcode ×6 → 429 (5 tries per IP per 10 min)', async ({ request }) => {
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    statuses.push((await request.post('/api/lab/operator', { data: { passcode: `wrong-${i}` } })).status());
  }
  expect(statuses.at(-1), `statuses: ${statuses.join(',')}`).toBe(429);
  expect(statuses.every((s) => s === 401 || s === 429)).toBe(true);
});
