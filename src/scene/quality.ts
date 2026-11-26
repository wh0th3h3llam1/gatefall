'use client';
// Quality tiers. Owner: Agent A. drei PerformanceMonitor → sceneStore.quality ('high' | 'low').
// low = DPR 1, no shadow map, opacity glass, cams at reduced segments.
import { useSceneStore } from './deps';

export type Quality = 'high' | 'low';

export function setQuality(q: Quality) {
  if (useSceneStore.getState().quality !== q) useSceneStore.setState({ quality: q });
}

/** `?tier=low|high` pins the tier for QA; the PerformanceMonitor is then ignored. */
export function forcedTier(): Quality | null {
  if (typeof window === 'undefined') return null;
  const t = new URLSearchParams(window.location.search).get('tier');
  return t === 'low' || t === 'high' ? t : null;
}

/** A coarse first guess before the monitor has data: phones and low-memory devices start low. */
export function initialQuality(): Quality {
  if (typeof window === 'undefined') return 'high';
  try {
    const url = new URL(window.location.href);
    const forced = url.searchParams.get('tier');
    if (forced === 'low' || forced === 'high') return forced;
  } catch {
    /* ignore */
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (nav.deviceMemory !== undefined && nav.deviceMemory <= 4) return 'low';
  if (window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 500) return 'low';
  return 'high';
}

export const DPR: Record<Quality, number | [number, number]> = { high: [1, 1.75], low: 1 };
