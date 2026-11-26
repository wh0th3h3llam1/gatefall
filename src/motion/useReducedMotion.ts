'use client';
// prefers-reduced-motion, mirrored into sceneStore.reducedMotion (A writes it). Owner: Agent A.
import { useSyncExternalStore } from 'react';
import { useEffect } from 'react';
import { useSceneStore } from '@/scene/deps';

const QUERY = '(prefers-reduced-motion: reduce)';

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}
const getSnapshot = () => window.matchMedia(QUERY).matches;
const getServerSnapshot = () => false;

/** Returns the live preference and keeps sceneStore.reducedMotion in sync. `?motion=reduce` forces it (QA). */
export function useReducedMotion(): boolean {
  const media = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const forced = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('motion') === 'reduce',
    () => false,
  );
  const reduced = media || forced;
  useEffect(() => {
    if (useSceneStore.getState().reducedMotion !== reduced) useSceneStore.setState({ reducedMotion: reduced });
  }, [reduced]);
  return reduced;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia(QUERY).matches || new URLSearchParams(window.location.search).get('motion') === 'reduce';
}
