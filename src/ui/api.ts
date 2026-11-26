'use client';

// Browser calls to Agent C's API (contracts §9), validated with the zod schemas.
// Error responses carry the same shapes (with `error`), so they parse too.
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

const NO_STORE: RequestInit = { cache: 'no-store' };
const JSON_POST = (body: unknown): RequestInit => ({
  ...NO_STORE,
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

export async function getConfig(): Promise<PublicConfig> {
  const res = await fetch('/api/config', NO_STORE);
  if (!res.ok) throw new Error(`config ${res.status}`);
  return PublicConfigSchema.parse(await res.json());
}

export async function getResults(source: DataSource): Promise<LabResults> {
  const res = await fetch(`/api/lab/results?source=${source}`, NO_STORE);
  return LabResultsSchema.parse(await res.json());
}

export async function refreshResults(source: DataSource): Promise<RefreshResult> {
  const res = await fetch(`/api/lab/refresh?source=${source}`, { ...NO_STORE, method: 'POST' });
  return RefreshResultSchema.parse(await res.json());
}

/** ok when the passcode set the operator cookie; status 401 wrong, 429 too many tries. */
export async function operatorLogin(passcode: string): Promise<{ ok: boolean; status: number }> {
  const res = await fetch('/api/lab/operator', JSON_POST({ passcode }));
  return { ok: res.ok, status: res.status };
}

export async function ship(source: DataSource, decision: 'variant' | 'control'): Promise<ShipResult> {
  const res = await fetch(`/api/lab/ship?source=${source}`, JSON_POST({ decision, confirm: 'SHIP' }));
  return ShipResultSchema.parse(await res.json());
}

/** Derived from Flagsmith's chance_to_win (Flagsmith itself returns no winner). */
export function leaderFrom(chanceToWin: number | null | undefined): 'near_miss' | 'scorecard' | null {
  if (chanceToWin == null) return null;
  if (chanceToWin >= 0.95) return 'near_miss';
  if (chanceToWin <= 0.05) return 'scorecard';
  return null;
}
