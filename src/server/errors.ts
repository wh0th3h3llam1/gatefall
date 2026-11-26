import 'server-only';

export type UpstreamErrorCode = 'AUTH' | 'RATE_LIMIT' | 'UPSTREAM';

/** Maps a non-2xx upstream status to the contract error code. */
export function codeForStatus(status: number): UpstreamErrorCode {
  if (status === 401 || status === 403) return 'AUTH';
  if (status === 429) return 'RATE_LIMIT';
  return 'UPSTREAM';
}

// Replaces the env key path segment with *** so no key ever leaves the server.
export function redactPath(path: string): string {
  const p = '/' + path.replace(/^\/+/, '');
  return p.replace(/\/environments\/[^/]+\//, '/environments/***/');
}

/** Short, key-free message from an upstream error body. */
export function upstreamMessage(status: number, json: unknown): string {
  const detail =
    json && typeof json === 'object' && 'detail' in json && typeof (json as { detail: unknown }).detail === 'string'
      ? (json as { detail: string }).detail
      : '';
  return redactSecrets(`Flagsmith returned ${status}${detail ? `: ${detail.slice(0, 200)}` : ''}`);
}

/** Last line of defence: strips any configured key value from a string. */
export function redactSecrets(s: string): string {
  let out = s;
  for (const name of ['FLAGSMITH_ADMIN_API_KEY', 'FLAGSMITH_ENV_KEY_REAL', 'FLAGSMITH_ENV_KEY_SIM', 'FLAGSMITH_SERVER_KEY_SIM']) {
    const v = process.env[name];
    if (v && v.length >= 6) out = out.split(v).join('***');
  }
  return out;
}

/** Parses Retry-After (seconds or HTTP date) or a "N seconds" upstream message; defaults to 300 s. */
export function retryAfterSeconds(header: string | null, json: unknown): number {
  if (header) {
    const n = Number(header);
    if (Number.isFinite(n) && n >= 0) return Math.ceil(n);
    const d = Date.parse(header);
    if (!Number.isNaN(d)) return Math.max(0, Math.ceil((d - Date.now()) / 1000));
  }
  const m = JSON.stringify(json ?? '').match(/(\d+)\s*(?:s\b|sec|second)/i);
  if (m) return Number(m[1]);
  return 300;
}
