// Browser Flagsmith client (contracts §10). Import from 'use client' components only.
// Verified against the installed @flagsmith/flagsmith 12.4.0 types.d.ts: init({ enableEvents,
// cacheFlags }), identify, getValue(key, { skipAnalytics }), getExperimentFlag,
// trackEvent(event, { value }), flushEvents. Exposure ($flag_exposure) comes ONLY from
// getExperimentFlag(), and only for an enrolled identity (flag.experiment.inExperiment).
//
// Event gating, so an unexposed player can never count:
// - before recordExposure(): run_started / run_finished / share are HELD (run 1 ends before the
//   first end screen); replay is dropped.
// - after recordExposure(): enrolled → held events are sent after the exposure, later ones directly;
//   not enrolled (or identify failed, or no persistent identity) → everything is dropped.
import flagsmith from '@flagsmith/flagsmith';
import type { IFlagsmithFeature, IFlagsmithTrait } from '@flagsmith/flagsmith/types';
import type { EndScreenVariant, EnvLabel } from '../contracts/types';
import { DEMO_IDENTITIES, isDemoKey } from './demoIdentities';
import { getOrCreateIdentity, type StorageLike } from './identity';
import {
  EV_REPLAY,
  EV_RUN_FINISHED,
  EV_RUN_STARTED,
  EV_SHARE,
  FLAG_END_SCREEN,
  TRAIT_DEVICE,
  TRAIT_HANDLE,
  VALUE_NEAR_MISS,
} from './names';

/** The subset of the 12.4.0 SDK we use; the real `flagsmith` default export satisfies it. */
export interface SdkLike {
  init(config: {
    environmentID: string;
    enableEvents: boolean;
    cacheFlags: boolean;
    fetch?: typeof fetch;
  }): Promise<void>;
  identify(userId: string, traits?: Record<string, IFlagsmithTrait>): Promise<void>;
  getValue(key: string, options?: { skipAnalytics?: boolean }): unknown;
  getExperimentFlag(featureName: string): IFlagsmithFeature | null;
  trackEvent(event: string, opts?: { value?: string | number | boolean | null }): void;
  flushEvents(): Promise<void>;
}

export interface PlayerTraits {
  handle?: string;
  device?: 'fine' | 'coarse';
}

export interface DebugState {
  identity: string | null;
  variant: EndScreenVariant;
  envLabel: EnvLabel;
  exposed: boolean;
  /** ISO time of the last flushEvents() we called. */
  lastFlushAt: string | null;
  /** Events handed to the SDK since that flush, plus events held before exposure. */
  queued: number;
}

export interface GfClientOptions {
  sdk: SdkLike;
  envKey: string | undefined;
  envLabel: EnvLabel;
  getStorage?: () => StorageLike | null;
  /** URL query string, read for the dev-only `?as=` override. */
  getSearch?: () => string;
  /** Passed to the SDK (Node has no XMLHttpRequest; browsers don't need it). */
  fetch?: typeof fetch;
  /** Scripts only (verify-live): use this exact identity. */
  identity?: string;
  identifyTimeoutMs?: number;
  now?: () => number;
}

type Held = { event: string; value?: number };
const MAX_HELD = 16;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms);
    p.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e)),
    );
  });
}

export function createGfClient(opts: GfClientOptions) {
  const now = opts.now ?? Date.now;
  let initP: Promise<void> | null = null;
  let identifyP: Promise<EndScreenVariant> | null = null;
  let identity: string | null = null;
  let persisted = false;
  let identified = false;
  let variant: EndScreenVariant = 'scorecard';
  let exposure: { inExperiment: boolean } | null = null;
  let held: Held[] = [];
  let queued = 0;
  let lastFlushAt: string | null = null;

  function initFlagsmith(): Promise<void> {
    initP ??= (async () => {
      if (!opts.envKey) throw new Error('NEXT_PUBLIC_FLAGSMITH_ENV_KEY is not set');
      // No preventFetch: in 12.4.0 it throws without defaultFlags. init (environment flags) + identify
      // (identity flags) = 2 requests per session, inside the budget in 05_AGENT_SPONSOR_FLAGSMITH.md.
      await opts.sdk.init({
        environmentID: opts.envKey,
        enableEvents: true,
        cacheFlags: false,
        ...(opts.fetch ? { fetch: opts.fetch } : {}),
      });
    })();
    return initP;
  }

  function resolveIdentity(): { id: string; persisted: boolean } {
    if (opts.identity) return { id: opts.identity, persisted: true };
    if (opts.envLabel === 'development') {
      const as = new URLSearchParams(opts.getSearch?.() ?? '').get('as');
      if (isDemoKey(as)) return { id: DEMO_IDENTITIES[as].identity, persisted: true };
    }
    return getOrCreateIdentity(opts.getStorage);
  }

  function readVariant(): EndScreenVariant {
    if (!identified) return 'scorecard';
    try {
      return opts.sdk.getValue(FLAG_END_SCREEN, { skipAnalytics: true }) === VALUE_NEAR_MISS ? 'near_miss' : 'scorecard';
    } catch {
      return 'scorecard';
    }
  }

  /** identify(gf_<uuid>, traits) → the end-screen variant. Never rejects: failure → 'scorecard', no events. */
  function ensureIdentified(traits?: PlayerTraits): Promise<EndScreenVariant> {
    identifyP ??= (async () => {
      try {
        const who = resolveIdentity();
        identity = who.id;
        persisted = who.persisted;
        const t: Record<string, IFlagsmithTrait> = {};
        if (traits?.handle) t[TRAIT_HANDLE] = traits.handle.slice(0, 40);
        if (traits?.device) t[TRAIT_DEVICE] = traits.device;
        await withTimeout(
          (async () => {
            await initFlagsmith();
            await opts.sdk.identify(who.id, t);
          })(),
          opts.identifyTimeoutMs ?? 5000,
        );
        identified = true;
      } catch {
        identified = false;
      }
      variant = readVariant();
      return variant;
    })();
    return identifyP;
  }

  function getEndScreen(): EndScreenVariant {
    return variant;
  }

  function send(event: string, value?: number) {
    try {
      opts.sdk.trackEvent(event, value === undefined ? undefined : { value });
      queued++;
    } catch {
      // the SDK throws only when events are disabled; nothing to do in the game
    }
  }

  /** getExperimentFlag('end_screen'): call ONCE when the first end screen renders. Idempotent. */
  function recordExposure(): { inExperiment: boolean } {
    if (exposure) return exposure;
    let inExperiment = false;
    if (identified && persisted) {
      try {
        const flag = opts.sdk.getExperimentFlag(FLAG_END_SCREEN);
        inExperiment = flag?.experiment?.inExperiment === true;
      } catch {
        inExperiment = false;
      }
    }
    exposure = { inExperiment };
    const release = held;
    held = [];
    if (inExperiment) for (const h of release) send(h.event, h.value);
    return exposure;
  }

  function track(event: string, value?: number, { holdBeforeExposure = true } = {}) {
    if (!exposure) {
      if (holdBeforeExposure && held.length < MAX_HELD) held.push({ event, value });
      return;
    }
    if (exposure.inExperiment) send(event, value);
  }

  async function flush(): Promise<void> {
    try {
      await opts.sdk.flushEvents();
    } catch {
      // dropped; Flagsmith retries nothing either
    }
    lastFlushAt = new Date(now()).toISOString();
    queued = 0;
  }

  /** visibilitychange/pagehide → flushEvents (events still buffered on exit are lost). Returns cleanup. */
  function flushOnHide(): () => void {
    if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
    const onVis = () => {
      if (document.visibilityState === 'hidden') void flush();
    };
    const onHide = () => void flush();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('pagehide', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('pagehide', onHide);
    };
  }

  function getDebugState(): DebugState {
    return {
      identity,
      variant,
      envLabel: opts.envLabel,
      exposed: exposure?.inExperiment === true,
      lastFlushAt,
      queued: queued + held.length,
    };
  }

  return {
    initFlagsmith,
    ensureIdentified,
    getEndScreen,
    recordExposure,
    trackRunStarted: (runIndex: number) => track(EV_RUN_STARTED, runIndex),
    trackRunFinished: (score: number) => track(EV_RUN_FINISHED, score),
    /** PRIMARY conversion: only the end-screen Play Again. Dropped unless the player was exposed. */
    trackReplay: () => track(EV_REPLAY, undefined, { holdBeforeExposure: false }),
    trackShare: () => track(EV_SHARE),
    flush,
    flushOnHide,
    getDebugState,
  };
}

export type GfClient = ReturnType<typeof createGfClient>;

function envLabelFromEnv(): EnvLabel {
  const label = process.env.NEXT_PUBLIC_GF_ENV_LABEL;
  return label === 'production' || label === 'simulation' ? label : 'development';
}

let defaultClient: GfClient | null = null;
function client(): GfClient {
  defaultClient ??= createGfClient({
    sdk: flagsmith, // type-checked against SdkLike: a renamed SDK method fails tsc here
    envKey: process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY,
    envLabel: envLabelFromEnv(),
    getSearch: () => (typeof location === 'undefined' ? '' : location.search),
  });
  return defaultClient;
}

// Contracts §10 API, bound to the browser singleton.
export const initFlagsmith = () => client().initFlagsmith();
export const ensureIdentified = (traits?: PlayerTraits) => client().ensureIdentified(traits);
export const getEndScreen = () => client().getEndScreen();
export const recordExposure = () => client().recordExposure();
export const trackRunStarted = (runIndex: number) => client().trackRunStarted(runIndex);
export const trackRunFinished = (score: number) => client().trackRunFinished(score);
export const trackReplay = () => client().trackReplay();
export const trackShare = () => client().trackShare();
export const flushEvents = () => client().flush();
export const flushOnHide = () => client().flushOnHide();
export const getDebugState = () => client().getDebugState();
