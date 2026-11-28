// M7 "Run the demo": real Flagsmith calls against the DEVELOPMENT environment only, through a separate
// SDK instance on NEXT_PUBLIC_FLAGSMITH_DEMO_ENV_KEY (a public client key). Every call is reported to
// `onCall` with a REAL result: the HTTP status Flagsmith returned, or the value the SDK returned.
// This never touches the main client (client.ts) or its exposure, and never the production env.
//
// Status capture: 12.4.0 lets init() take a `fetch`. We pass a wrapper that delegates to the platform
// fetch unchanged and records status + latency only for requests carrying the demo env key. (The SDK
// keeps one fetch per module, so other instances' requests also pass through it, untouched.)
import { createFlagsmithInstance } from '@flagsmith/flagsmith';
import type { IFlagsmithFeature, IFlagsmithTrait } from '@flagsmith/flagsmith/types';
import { LabResultsResponseSchema, type LabResultsResponse } from '../contracts/api';
import { EV_REPLAY, EV_RUN_FINISHED, EV_RUN_STARTED, FLAG_END_SCREEN, TRAIT_DEVICE, TRAIT_HANDLE, VALUE_NEAR_MISS } from './names';

export type DemoCall = { id: number; kind: 'sdk' | 'admin'; call: string; result: string; ok: boolean; ms: number; at: string };

const DEMO_KEY = process.env.NEXT_PUBLIC_FLAGSMITH_DEMO_ENV_KEY;
// Refuse to run the demo on the page's own key outside development: demo traffic must never reach prod.
export const DEMO_AVAILABLE: boolean =
  !!DEMO_KEY && (DEMO_KEY !== process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY || process.env.NEXT_PUBLIC_GF_ENV_LABEL === 'development');

/** The subset of the 12.4.0 SDK used by the demo. */
export interface DemoSdk {
  init(config: { environmentID: string; enableEvents: boolean; cacheFlags: boolean; fetch?: typeof fetch }): Promise<void>;
  identify(userId: string, traits?: Record<string, IFlagsmithTrait>): Promise<void>;
  getExperimentFlag(featureName: string): IFlagsmithFeature | null;
  trackEvent(event: string, opts?: { value?: string | number | boolean | null }): void;
  flushEvents(): Promise<void>;
}

export interface DemoDeps {
  sdk?: DemoSdk;
  envKey?: string;
  /** The network fetch (platform fetch by default); also used for the results route. */
  fetch?: typeof fetch;
  uuid?: () => string;
  now?: () => number;
  device?: 'fine' | 'coarse';
}

type Hit = { url: string; status: number; ms: number };

function headerKey(input: RequestInfo | URL, init?: RequestInit): string | null {
  try {
    const fromInit = init?.headers ? new Headers(init.headers).get('x-environment-key') : null;
    if (fromInit) return fromInit;
    return typeof Request !== 'undefined' && input instanceof Request ? input.headers.get('x-environment-key') : null;
  } catch {
    return null;
  }
}

const pathOf = (url: string) => {
  try {
    const u = new URL(url);
    return u.host.split('.')[0] + u.pathname;
  } catch {
    return url;
  }
};

function detectDevice(): 'fine' | 'coarse' {
  try {
    return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine';
  } catch {
    return 'fine';
  }
}

export function createDemoSession(onCall: (c: DemoCall) => void, deps: DemoDeps = {}) {
  const envKey = deps.envKey ?? DEMO_KEY;
  const baseFetch: typeof fetch = deps.fetch ?? ((...a) => fetch(...a));
  const now = deps.now ?? Date.now;
  const short = (deps.uuid ?? (() => crypto.randomUUID()))().replace(/-/g, '').slice(0, 8).toLowerCase();
  const identity = `gf_demo_${short}`;
  const hits: Hit[] = [];
  let seq = 0;

  const recordingFetch: typeof fetch = async (input, init) => {
    const mine = envKey !== undefined && headerKey(input, init) === envKey;
    const t = now();
    const res = await baseFetch(input, init);
    if (mine) hits.push({ url: typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, status: res.status, ms: now() - t });
    return res;
  };

  const sdk: DemoSdk = deps.sdk ?? createFlagsmithInstance();
  let initP: Promise<void> | null = null;

  function emit(kind: DemoCall['kind'], call: string, result: string, ok: boolean, ms: number) {
    onCall({ id: ++seq, kind, call, result, ok, ms, at: new Date(now()).toISOString() });
  }

  /**
   * Runs an SDK step and reports it with the HTTP statuses it produced (or "ok <ms>" when it made no
   * request). Never rejects: a failure is reported through onCall and resolves to undefined.
   */
  async function step<T>(call: string, fn: () => Promise<T>, describe: (v: T) => string | null = () => null): Promise<T | undefined> {
    const from = hits.length;
    const t = now();
    try {
      const v = await fn();
      const http = hits.slice(from);
      const statuses = http.map((h) => `${h.status} ${pathOf(h.url)}`).join(', ');
      const value = describe(v);
      const result = [value, statuses].filter(Boolean).join(' · ') || `ok ${now() - t} ms`;
      emit('sdk', call, result, http.every((h) => h.status >= 200 && h.status < 300), now() - t);
      return v;
    } catch (err) {
      const http = hits.slice(from);
      const status = http.length ? `${http[http.length - 1].status} ${pathOf(http[http.length - 1].url)}` : String(err instanceof Error ? err.message : err);
      emit('sdk', call, status, false, now() - t);
      return undefined;
    }
  }

  let ready = false;
  function init(): Promise<void> {
    initP ??= (async () => {
      if (!envKey) {
        emit('sdk', 'init', 'NEXT_PUBLIC_FLAGSMITH_DEMO_ENV_KEY is not set', false, 0);
        return;
      }
      await step('init({ environment: development, enableEvents: true })', async () => {
        await sdk.init({ environmentID: envKey, enableEvents: true, cacheFlags: false, fetch: recordingFetch });
        ready = true;
      });
    })();
    return initP;
  }

  let started = false;
  /** Before a successful start() nothing is sent; the attempt is reported instead. */
  function notStarted(call: string): boolean {
    if (started) return false;
    emit('sdk', call, 'skipped: demo session not started (init or identify failed)', false, 0);
    return true;
  }

  const track = async (event: string, value?: number): Promise<void> => {
    if (notStarted(`trackEvent("${event}")`)) return;
    await step(`trackEvent("${event}"${value === undefined ? '' : `, { value: ${value} }`}) + flushEvents()`, async () => {
      sdk.trackEvent(event, value === undefined ? undefined : { value });
      await sdk.flushEvents();
    });
  };

  return {
    identity,
    /** Every method resolves (never rejects); failures arrive through onCall with ok: false. */
    async start(): Promise<void> {
      await init();
      if (!ready) return;
      await step(`identify("${identity}", { device, handle: "demo" })`, async () => {
        await sdk.identify(identity, { [TRAIT_DEVICE]: deps.device ?? detectDevice(), [TRAIT_HANDLE]: 'demo' });
        started = true;
      });
    },
    runStarted: () => track(EV_RUN_STARTED, 1),
    runFinished: (score: number) => track(EV_RUN_FINISHED, score),
    /** getExperimentFlag on DEV (experiment 698) fires $flag_exposure; flushed so the status is real. */
    async exposeEndScreen(): Promise<'scorecard' | 'near_miss'> {
      if (notStarted(`getExperimentFlag("${FLAG_END_SCREEN}")`)) return 'scorecard';
      const flag = await step(
        `getExperimentFlag("${FLAG_END_SCREEN}") + flushEvents()`,
        async () => {
          const f = sdk.getExperimentFlag(FLAG_END_SCREEN);
          await sdk.flushEvents();
          return f;
        },
        (f) =>
          f
            ? `${String(f.value)}${f.experiment ? ` (experiment ${f.experiment.id}, ${f.experiment.inExperiment ? 'enrolled' : 'not enrolled'})` : ''}`
            : 'flag not found',
      );
      return flag?.value === VALUE_NEAR_MISS ? 'near_miss' : 'scorecard';
    },
    replay: () => track(EV_REPLAY),
    /** GET /api/lab/results?source=dev (server proxies the Flagsmith admin API, read only). */
    async results(): Promise<LabResultsResponse | null> {
      const call = 'GET /api/lab/results?source=dev';
      const t = now();
      try {
        const res = await baseFetch('/api/lab/results?source=dev', { cache: 'no-store' });
        const parsed = LabResultsResponseSchema.safeParse(await res.json().catch(() => null));
        const body = parsed.success ? parsed.data : null;
        const detail = body ? (body.error ? body.error.code : (body.experiment?.status ?? 'ok')) : 'unexpected body';
        emit('admin', call, `${res.status} · ${detail}`, res.ok && !!body, now() - t);
        return body;
      } catch (err) {
        emit('admin', call, String(err instanceof Error ? err.message : err), false, now() - t);
        return null;
      }
    },
  };
}

export type DemoSession = ReturnType<typeof createDemoSession>;
