// M7 remote control: demo_mode, site_banner, demo_speed, read from the page's OWN environment
// (production on Vercel). A separate SDK instance with no identity and events OFF reads environment
// flags only, so it can never record an exposure or touch the end_screen experiment.
// Polls every 30 s; toggling a flag in Flagsmith updates the open page. Unreachable → REMOTE_DEFAULTS.
import { createFlagsmithInstance } from '@flagsmith/flagsmith';
import type { IFlags } from '@flagsmith/flagsmith/types';
import { FLAG_DEMO_MODE, FLAG_DEMO_SPEED, FLAG_SITE_BANNER } from './names';

export type RemoteFlags = { demoMode: boolean; banner: string | null; demoSpeed: number };
export const REMOTE_DEFAULTS: RemoteFlags = { demoMode: true, banner: null, demoSpeed: 1 };

export const DEMO_SPEED_MIN = 0.5;
export const DEMO_SPEED_MAX = 3;
export const REMOTE_POLL_MS = 30_000;
const BANNER_MAX = 200;

export function clampDemoSpeed(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(n)) return REMOTE_DEFAULTS.demoSpeed;
  return Math.min(DEMO_SPEED_MAX, Math.max(DEMO_SPEED_MIN, n));
}

/** Environment flags → RemoteFlags. A missing flag keeps its default. */
export function toRemoteFlags(flags: IFlags | null | undefined): RemoteFlags {
  const demo = flags?.[FLAG_DEMO_MODE];
  const banner = flags?.[FLAG_SITE_BANNER];
  const speed = flags?.[FLAG_DEMO_SPEED];
  const text = banner?.enabled && typeof banner.value === 'string' ? banner.value.trim().slice(0, BANNER_MAX) : '';
  return {
    demoMode: demo ? demo.enabled : REMOTE_DEFAULTS.demoMode,
    banner: text || null,
    demoSpeed: speed?.enabled ? clampDemoSpeed(speed.value) : REMOTE_DEFAULTS.demoSpeed,
  };
}

const same = (a: RemoteFlags, b: RemoteFlags) => a.demoMode === b.demoMode && a.banner === b.banner && a.demoSpeed === b.demoSpeed;

/** The subset of the 12.4.0 SDK used here. */
export interface RemoteSdk {
  init(config: { environmentID: string; cacheFlags: boolean; fetch?: typeof fetch; onChange?: () => void }): Promise<void>;
  getFlags(): Promise<void>;
  getAllFlags(): IFlags;
}

export interface RemoteStoreOptions {
  sdk: RemoteSdk;
  envKey: string | undefined;
  pollMs?: number;
  fetch?: typeof fetch;
}

export function createRemoteFlagsStore(opts: RemoteStoreOptions) {
  let current: RemoteFlags = REMOTE_DEFAULTS;
  const listeners = new Set<(f: RemoteFlags) => void>();
  let started = false;
  let timer: ReturnType<typeof setInterval> | null = null;

  function update() {
    let next: RemoteFlags;
    try {
      next = toRemoteFlags(opts.sdk.getAllFlags());
    } catch {
      return;
    }
    if (same(next, current)) return;
    current = next; // new object only on change: safe as a useSyncExternalStore snapshot
    for (const cb of listeners) cb(current);
  }

  function start() {
    if (started || !opts.envKey) return;
    started = true;
    opts.sdk
      .init({ environmentID: opts.envKey, cacheFlags: false, onChange: update, ...(opts.fetch ? { fetch: opts.fetch } : {}) })
      .then(update, () => {
        // unreachable: keep the defaults; the poll below retries
      });
    timer = setInterval(() => {
      opts.sdk.getFlags().then(update, () => {});
    }, opts.pollMs ?? REMOTE_POLL_MS);
  }

  return {
    get: (): RemoteFlags => {
      start();
      return current;
    },
    /** Calls `cb` now with the current value, then on every change. Returns the unsubscribe. */
    subscribe(cb: (f: RemoteFlags) => void): () => void {
      listeners.add(cb);
      start();
      cb(current);
      return () => {
        listeners.delete(cb);
      };
    },
    /** Tests only. */
    stop() {
      if (timer) clearInterval(timer);
      timer = null;
    },
  };
}

let store: ReturnType<typeof createRemoteFlagsStore> | null = null;
function browserStore() {
  store ??= createRemoteFlagsStore({ sdk: createFlagsmithInstance(), envKey: process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY });
  return store;
}

/** Current remote flags. On the server (SSR) always REMOTE_DEFAULTS; nothing is fetched. */
export function getRemoteFlags(): RemoteFlags {
  return typeof window === 'undefined' ? REMOTE_DEFAULTS : browserStore().get();
}

export function subscribeRemoteFlags(cb: (f: RemoteFlags) => void): () => void {
  if (typeof window === 'undefined') {
    cb(REMOTE_DEFAULTS);
    return () => {};
  }
  return browserStore().subscribe(cb);
}
