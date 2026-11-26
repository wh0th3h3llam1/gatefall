// Server-only entry point for the Flagsmith Admin API (C's route handlers import this).
// The implementation lives in ./adminCore so the Node scripts can share it without `server-only`.
import 'server-only';
import { adminConfigFromEnv, createAdmin, type Admin } from './adminCore';

export * from './adminCore';

let cached: Admin | null = null;

/** The admin client from server env vars, or null when FLAGSMITH_ADMIN_API_KEY is missing (→ CONFIG). */
export function getAdmin(): Admin | null {
  if (cached) return cached;
  const cfg = adminConfigFromEnv();
  cached = cfg ? createAdmin(cfg) : null;
  return cached;
}
