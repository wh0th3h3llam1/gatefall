// Flagsmith Admin (management) API wrapper. Auth: Organisation API key → `Authorization: Api-Key <key>`.
// No `server-only` import here so the Node scripts can use it; the app imports `./admin` instead.
// Signatures match what Agent C codes against (side-session note c-api-signatures-for-D.md):
// HTTP errors come back as `status`; only network errors and timeouts THROW (AdminNetworkError).

export type Method = 'GET' | 'POST';

/** GET with opts → fetch(url, { next: { revalidate, tags } }) (Next data cache); without → cache: 'no-store'. */
export interface AdminFetchOpts {
  revalidate?: number;
  tags?: string[];
}

export interface AdminCall<T = unknown> {
  method: Method;
  status: number;
  ok: boolean;
  ms: number;
  /** Relative to FLAGSMITH_API_URL, UNREDACTED (contains the env key). Show `redactPath(path)` instead. */
  path: string;
  /** null on an empty body (refresh → 202 empty) or non-JSON. */
  json: T | null;
  /** Raw body text, admin key scrubbed. */
  text: string;
  /** Raw Retry-After header (429 → RATE_LIMIT). */
  retryAfter: string | null;
  /** Upstream Date header (→ LabResults.fetchedAt; survives a cache hit). */
  date: string | null;
}

export class AdminNetworkError extends Error {
  method: Method;
  path: string;
  constructor(method: Method, path: string, cause: unknown) {
    super(`${method} ${redactPath(path)} failed: ${String(cause)}`);
    this.name = 'AdminNetworkError';
    this.method = method;
    this.path = path;
  }
}

export type RolloutDecision = 'control' | 'variant' | 'disable';
export interface CompleteBody {
  rollout_decision: RolloutDecision;
  /** mv option id; required with 'variant'. */
  rollout_variant?: number;
}

export interface AdminConfig {
  apiUrl: string;
  adminKey: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export type UpstreamErrorCode = 'AUTH' | 'RATE_LIMIT' | 'NOT_FOUND' | 'UPSTREAM';
export function upstreamErrorCode(status: number): UpstreamErrorCode | null {
  if (status >= 200 && status < 300) return null;
  if (status === 401 || status === 403) return 'AUTH';
  if (status === 429) return 'RATE_LIMIT';
  if (status === 404) return 'NOT_FOUND';
  return 'UPSTREAM';
}

/** `/environments/<key>/…` → `/environments/***\/…` (what the Proof drawer may show). */
export function redactPath(path: string): string {
  return path.replace(/\/environments\/[^/]+\//, '/environments/***/');
}

export function redact(text: string, secrets: readonly (string | undefined)[]): string {
  let out = text;
  for (const s of secrets) if (s && s.length >= 8) out = out.split(s).join('***');
  return out;
}

export function createAdmin(cfg: AdminConfig) {
  const base = cfg.apiUrl.replace(/\/+$/, '');
  const doFetch = cfg.fetch ?? fetch;

  async function request<T = unknown>(method: Method, path: string, body?: unknown, opts?: AdminFetchOpts): Promise<AdminCall<T>> {
    const started = Date.now();
    const caching: RequestInit =
      method === 'GET' && opts && (opts.revalidate !== undefined || opts.tags)
        ? ({ next: { revalidate: opts.revalidate, tags: opts.tags } } as RequestInit)
        : { cache: 'no-store' };
    let res: Response;
    let text: string;
    try {
      res = await doFetch(base + path, {
        ...caching,
        method,
        headers: { Authorization: `Api-Key ${cfg.adminKey}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(cfg.timeoutMs ?? 15_000),
      });
      text = await res.text();
    } catch (err) {
      throw new AdminNetworkError(method, path, err);
    }
    let json: T | null = null;
    try {
      json = text ? (JSON.parse(text) as T) : null;
    } catch {
      json = null;
    }
    return {
      method,
      status: res.status,
      ok: res.ok,
      ms: Date.now() - started,
      path,
      json,
      text: redact(text, [cfg.adminKey]),
      retryAfter: res.headers.get('retry-after'),
      date: res.headers.get('date'),
    };
  }

  const env = (envKey: string) => `/environments/${encodeURIComponent(envKey)}`;
  const exp = (envKey: string, id: number) => `${env(envKey)}/experiments/${id}`;

  return {
    request,
    getEnvironment: (envKey: string) => request('GET', `${env(envKey)}/`),
    listExperiments: (envKey: string) => request('GET', `${env(envKey)}/experiments/`),
    getExperiment: (envKey: string, id: number, opts?: AdminFetchOpts) => request('GET', `${exp(envKey, id)}/`, undefined, opts),
    getResults: (envKey: string, id: number, opts?: AdminFetchOpts) => request('GET', `${exp(envKey, id)}/results/`, undefined, opts),
    /** 202 with an empty body; Flagsmith allows one refresh per 5 minutes. */
    refreshResults: (envKey: string, id: number) => request('POST', `${exp(envKey, id)}/results/refresh/`),
    getExposures: (envKey: string, id: number, opts?: AdminFetchOpts) => request('GET', `${exp(envKey, id)}/exposures/`, undefined, opts),
    refreshExposures: (envKey: string, id: number) => request('POST', `${exp(envKey, id)}/exposures/refresh/`),
    createExperiment: (envKey: string, body: unknown) => request('POST', `${env(envKey)}/experiments/`, body),
    startExperiment: (envKey: string, id: number) => request('POST', `${exp(envKey, id)}/start/`),
    /** Ship. Production: exactly once, on camera. */
    completeExperiment: (envKey: string, id: number, body: CompleteBody) => request('POST', `${exp(envKey, id)}/complete/`, body),
    listWarehouseConnections: (envKey: string) => request('GET', `${env(envKey)}/warehouse-connections/`),
    /** `{ events: string[], is_truncated }`: distinct event names the warehouse has seen. */
    getWarehouseEvents: (envKey: string, connectionId: number) =>
      request('GET', `${env(envKey)}/warehouse-connections/${connectionId}/events/`),
  };
}

export type Admin = ReturnType<typeof createAdmin>;

export type Source = 'real' | 'sim';
export interface SourceConfig {
  source: Source;
  envKey: string;
  experimentId: number;
  variantOptionId: number;
}

/** Reads contracts §8 env vars for one source. Returns null (→ CONFIG error) if any is missing. */
export function sourceConfigFromEnv(source: Source, envVars: Record<string, string | undefined> = process.env): SourceConfig | null {
  const suffix = source === 'real' ? 'REAL' : 'SIM';
  const envKey = envVars[`FLAGSMITH_ENV_KEY_${suffix}`];
  const experimentId = Number(envVars[`FLAGSMITH_EXPERIMENT_ID_${suffix}`]);
  const variantOptionId = Number(envVars[`FLAGSMITH_VARIANT_OPTION_ID_${suffix}`]);
  if (!envKey || !Number.isInteger(experimentId) || experimentId <= 0 || !Number.isInteger(variantOptionId) || variantOptionId <= 0) {
    return null;
  }
  return { source, envKey, experimentId, variantOptionId };
}

export function adminConfigFromEnv(envVars: Record<string, string | undefined> = process.env): AdminConfig | null {
  const adminKey = envVars.FLAGSMITH_ADMIN_API_KEY;
  if (!adminKey) return null;
  return { apiUrl: envVars.FLAGSMITH_API_URL || 'https://api.flagsmith.com/api/v1/', adminKey };
}
