'use client';

// Browser calls to Agent C's API (contracts §9), validated with the zod schemas.
// In development only, a route that answers 404 (not merged yet) falls back to a stub built from
// the real Flagsmith fixtures; the result says `stub: true` so the UI can label it.
import {
  LabResultsSchema,
  PublicConfigSchema,
  RefreshResultSchema,
  ShipResultSchema,
  type LabResults,
  type PublicConfig,
  type RefreshResult,
  type ShipResult,
} from '../contracts/api';
import type { DataSource } from '../contracts/types';
import { IS_DEV_ENV } from './env';
import { stubConfig, stubResults, stubShip } from './_stubs/labApi';

export interface Fetched<T> {
  data: T;
  stub: boolean;
}

class NotMerged extends Error {}

async function call(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(path, { cache: 'no-store', ...init });
  if (res.status === 404 && IS_DEV_ENV) throw new NotMerged(path);
  return res;
}

export async function getConfig(): Promise<Fetched<PublicConfig>> {
  try {
    const res = await call('/api/config');
    if (!res.ok) throw new Error(`config ${res.status}`);
    return { data: PublicConfigSchema.parse(await res.json()), stub: false };
  } catch (e) {
    if (e instanceof NotMerged) return { data: stubConfig(), stub: true };
    throw e;
  }
}

export async function getResults(source: DataSource): Promise<Fetched<LabResults>> {
  try {
    const res = await call(`/api/lab/results?source=${source}`);
    const body = await res.json();
    return { data: LabResultsSchema.parse(body), stub: false };
  } catch (e) {
    if (e instanceof NotMerged) return { data: stubResults(source), stub: true };
    throw e;
  }
}

export async function refreshResults(source: DataSource): Promise<Fetched<RefreshResult>> {
  try {
    const res = await call(`/api/lab/refresh?source=${source}`, { method: 'POST' });
    return { data: RefreshResultSchema.parse(await res.json()), stub: false };
  } catch (e) {
    if (e instanceof NotMerged) return { data: { ok: true, upstreamStatus: 202 }, stub: true };
    throw e;
  }
}

/** Returns true when the passcode unlocked the operator cookie. */
export async function operatorLogin(passcode: string): Promise<Fetched<{ ok: boolean; status: number }>> {
  try {
    const res = await call('/api/lab/operator', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    return { data: { ok: res.ok, status: res.status }, stub: false };
  } catch (e) {
    // stub: the passcode "stub" unlocks, so the Ship flow can be rehearsed before C merges
    if (e instanceof NotMerged) return { data: { ok: passcode === 'stub', status: passcode === 'stub' ? 200 : 401 }, stub: true };
    throw e;
  }
}

export async function ship(source: DataSource, decision: 'variant' | 'control'): Promise<Fetched<ShipResult>> {
  try {
    const res = await call(`/api/lab/ship?source=${source}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision, confirm: 'SHIP' }),
    });
    return { data: ShipResultSchema.parse(await res.json()), stub: false };
  } catch (e) {
    if (e instanceof NotMerged) return { data: stubShip(decision), stub: true };
    throw e;
  }
}

/** Derived from Flagsmith's chance_to_win (Flagsmith itself returns no winner). */
export function leaderFrom(chanceToWin: number | null | undefined): 'near_miss' | 'scorecard' | null {
  if (chanceToWin == null) return null;
  if (chanceToWin >= 0.95) return 'near_miss';
  if (chanceToWin <= 0.05) return 'scorecard';
  return null;
}

export function primaryMetric(r: LabResults | null | undefined) {
  return r?.results?.metrics.find((m) => m.role === 'primary') ?? null;
}
