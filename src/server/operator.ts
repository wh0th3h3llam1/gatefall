// Operator auth for the Ship lever (contracts §9, 04 T4).
// Cookie gf_op = base64url(expiryMs) + "." + base64url(HMAC-SHA256(secret, expiryMs)). No DB, no session store.
import 'server-only';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const OPERATOR_COOKIE = 'gf_op';
export const OPERATOR_TTL_S = 4 * 60 * 60;

function secret(): string | null {
  const s = process.env.OPERATOR_COOKIE_SECRET;
  return s && s.length >= 32 ? s : null;
}

export function operatorEnabled(): boolean {
  return !!process.env.OPERATOR_PASSCODE && secret() !== null;
}

const b64u = (b: Buffer | string) => Buffer.from(b).toString('base64url');
const mac = (key: string, payload: string) => createHmac('sha256', key).update(payload).digest();

export function signOperator(now = Date.now()): string {
  const key = secret();
  if (!key) throw new Error('OPERATOR_COOKIE_SECRET missing or shorter than 32 chars');
  const exp = String(now + OPERATOR_TTL_S * 1000);
  return `${b64u(exp)}.${b64u(mac(key, exp))}`;
}

export function verifyOperator(cookie: string | undefined | null, now = Date.now()): boolean {
  const key = secret();
  if (!key || !cookie || cookie.length > 200) return false;
  const [expPart, sigPart, extra] = cookie.split('.');
  if (!expPart || !sigPart || extra !== undefined) return false;
  const exp = Buffer.from(expPart, 'base64url').toString();
  if (!/^\d{13}$/.test(exp) || Number(exp) <= now) return false;
  const expected = mac(key, exp);
  const given = Buffer.from(sigPart, 'base64url');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Constant-time passcode check: SHA-256 both sides so the buffers are always equal length. */
export function passcodeMatches(given: string): boolean {
  const real = process.env.OPERATOR_PASSCODE;
  if (!real) return false;
  const h = (s: string) => createHash('sha256').update(s, 'utf8').digest();
  return timingSafeEqual(h(given), h(real));
}

/** Reads gf_op from a Cookie header without pulling in next/headers. */
export function readOperatorCookie(req: Request): string | null {
  const header = req.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === OPERATOR_COOKIE) return v.join('=');
  }
  return null;
}

export function operatorCookieHeader(value: string): string {
  return `${OPERATOR_COOKIE}=${value}; Path=/api/lab; Max-Age=${OPERATOR_TTL_S}; HttpOnly; Secure; SameSite=Strict`;
}

// ---- naive in-memory rate limit: 5 failed tries per IP per 10 min ----
// Resets on cold start and is per-instance on serverless (accepted for a presenter-only passcode; see README).
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILS = 5;
const fails = new Map<string, number[]>();

export function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

/** Seconds until this IP may try again, or 0 if it is allowed now. */
export function lockedForS(ip: string, now = Date.now()): number {
  const recent = (fails.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  fails.set(ip, recent);
  if (fails.size > 10_000) fails.clear(); // bound memory
  return recent.length >= MAX_FAILS ? Math.ceil((recent[0] + WINDOW_MS - now) / 1000) : 0;
}

export function recordFail(ip: string, now = Date.now()): void {
  fails.set(ip, [...(fails.get(ip) ?? []), now]);
}
