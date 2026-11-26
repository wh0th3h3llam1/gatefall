import 'server-only';
import { envLabel } from './env';
import { redactSecrets } from './errors';

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

/**
 * Same-origin guard for state-changing routes (contracts §9, 04 T3).
 * Accepts NEXT_PUBLIC_SITE_URL's origin, the request's own origin, and (outside production) localhost.
 * A missing Origin header is rejected (browsers always send it on POST fetch).
 */
export function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  if (LOCAL.test(origin) && envLabel() !== 'production') return true;
  try {
    const site = process.env.NEXT_PUBLIC_SITE_URL;
    if (site && new URL(site).origin === origin) return true;
    return new URL(req.url).origin === origin;
  } catch {
    return false;
  }
}

/** JSON response, no-store, with any configured key value scrubbed from the serialized body (defence in depth). */
export function json(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(redactSecrets(JSON.stringify(body)), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

/** Reads a small JSON body; null when empty, too large or not JSON. */
export async function readJson(req: Request, maxBytes = 1024): Promise<unknown> {
  const text = await req.text().catch(() => '');
  if (!text || text.length > maxBytes) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
