// STUB of Agent D's src/flagsmith/client.ts (contracts §10), with the exact public signatures.
// It sends NOTHING to Flagsmith: the variant is a local 50/50 hash of the identity, and every call
// is recorded in getDebugState().calls so the flow can be checked. Swap it for the real client by
// changing the one re-export in src/ui/flagsmith.ts. Listed under Mocks in PROGRESS.md.
'use client';

import type { EndScreenVariant, EnvLabel } from '../../contracts/types';
import {
  EV_REPLAY,
  EV_RUN_FINISHED,
  EV_RUN_STARTED,
  EV_SHARE,
  IDENTITY_PREFIX,
  IDENTITY_STORAGE_KEY,
  VALUE_CONTROL,
  VALUE_NEAR_MISS,
} from '../../flagsmith/names';

export type Traits = Record<string, string | number | boolean>;

export interface FlagsmithDebugState {
  identity: string | null;
  variant: EndScreenVariant | null;
  envLabel: EnvLabel;
  exposed: boolean;
  lastFlushAt: string | null;
  queued: number;
  /** stub only: every call in order */
  calls?: { name: string; value?: number | string; at: number }[];
  stub?: true;
}

const envLabel = (process.env.NEXT_PUBLIC_GF_ENV_LABEL ?? 'development') as EnvLabel;

const state = {
  inited: false,
  identity: null as string | null,
  variant: null as EndScreenVariant | null,
  identified: false,
  exposed: false,
  queue: [] as { event: string; value?: number }[],
  lastFlushAt: null as string | null,
  calls: [] as { name: string; value?: number | string; at: number }[],
};

function log(name: string, value?: number | string) {
  state.calls.push({ name, value, at: Math.round(performance.now()) });
}

function readIdentity(): string {
  try {
    const saved = localStorage.getItem(IDENTITY_STORAGE_KEY);
    if (saved && saved.startsWith(IDENTITY_PREFIX)) return saved;
    const id = IDENTITY_PREFIX + crypto.randomUUID();
    localStorage.setItem(IDENTITY_STORAGE_KEY, id);
    return id;
  } catch {
    return IDENTITY_PREFIX + crypto.randomUUID();
  }
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function param(name: string): string | null {
  if (typeof location === 'undefined') return null;
  return new URLSearchParams(location.search).get(name);
}

export async function initFlagsmith(): Promise<void> {
  if (state.inited) return;
  state.inited = true;
  log('initFlagsmith');
}

export async function ensureIdentified(traits?: Traits): Promise<EndScreenVariant> {
  log('ensureIdentified', traits ? JSON.stringify(traits) : undefined);
  if (state.identified && state.variant) return state.variant;
  await new Promise((r) => setTimeout(r, 120)); // network-ish
  if (envLabel === 'development' && param('fsfail') === '1') {
    state.identified = false;
    state.variant = VALUE_CONTROL;
    throw new Error('stub: identify failed (?fsfail=1)');
  }
  state.identity = readIdentity();
  const as = envLabel === 'development' ? param('as') : null;
  if (as === 'demo_control') state.variant = VALUE_CONTROL;
  else if (as === 'demo_near_miss') state.variant = VALUE_NEAR_MISS;
  else state.variant = hash(state.identity) % 2 === 0 ? VALUE_CONTROL : VALUE_NEAR_MISS;
  state.identified = true;
  return state.variant;
}

export function getEndScreen(): EndScreenVariant {
  return state.variant ?? VALUE_CONTROL;
}

export function recordExposure(): { inExperiment: boolean } {
  log('recordExposure');
  if (!state.identified) return { inExperiment: false };
  if (!state.exposed) {
    state.exposed = true;
    state.queue.push({ event: '$flag_exposure' });
  }
  return { inExperiment: true };
}

function track(event: string, value?: number) {
  log(event, value);
  // Rule (contracts §10): no identify, or no exposure yet for replay, means no events.
  if (!state.identified) return;
  if (event === EV_REPLAY && !state.exposed) return;
  state.queue.push({ event, value });
}

export function trackRunStarted(runIndex: number): void {
  track(EV_RUN_STARTED, runIndex);
}
export function trackRunFinished(score: number): void {
  track(EV_RUN_FINISHED, score);
}
export function trackReplay(): void {
  track(EV_REPLAY);
}
export function trackShare(): void {
  track(EV_SHARE);
}

export function flushOnHide(): () => void {
  const onHide = () => {
    if (document.visibilityState !== 'hidden') return;
    if (state.queue.length === 0) return;
    state.queue = [];
    state.lastFlushAt = new Date().toISOString();
    log('flushEvents');
  };
  document.addEventListener('visibilitychange', onHide);
  return () => document.removeEventListener('visibilitychange', onHide);
}

export function getDebugState(): FlagsmithDebugState {
  return {
    identity: state.identity,
    variant: state.variant,
    envLabel,
    exposed: state.exposed,
    lastFlushAt: state.lastFlushAt,
    queued: state.queue.length,
    calls: state.calls.slice(),
    stub: true,
  };
}
