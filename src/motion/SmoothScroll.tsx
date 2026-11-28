'use client';
// Smooth scroll: Lenis driven by the GSAP ticker, feeding ScrollTrigger. Owner: Agent A. UI_SPEC §7.
// Mounted by B in app/layout.tsx on "/" only. Off for (pointer: coarse) and reduced motion: native scroll.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { ReactLenis, useLenis, type LenisRef } from 'lenis/react';
import type Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LENIS_LERP } from './tokens';
import { useReducedMotion } from './useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

let instance: Lenis | null = null;
/** The page's Lenis instance, or null when smooth scroll is off (coarse pointer, reduced motion). */
export function getLenis(): Lenis | null {
  return instance;
}

const COARSE = '(pointer: coarse)';
function subscribeCoarse(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** Keeps ScrollTrigger in step with Lenis's virtual scroll (must sit inside <ReactLenis>). */
function ScrollTriggerSync() {
  useLenis(() => ScrollTrigger.update());
  return null;
}

function LenisDriver({ children }: { children: ReactNode }) {
  const ref = useRef<LenisRef>(null);
  useEffect(() => {
    // ReactLenis creates its instance after this effect runs (it lands in the ref on a later render), so the
    // instance is read on every tick rather than captured once.
    const update = (time: number) => {
      const lenis = ref.current?.lenis ?? null;
      instance = lenis;
      lenis?.raf(time * 1000);
    };
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(update);
      instance = null;
    };
  }, []);
  return (
    <ReactLenis root options={{ lerp: LENIS_LERP, autoRaf: false, anchors: true }} ref={ref}>
      <ScrollTriggerSync />
      {children}
    </ReactLenis>
  );
}

export function SmoothScroll({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion();
  const coarse = useSyncExternalStore(
    subscribeCoarse,
    () => window.matchMedia(COARSE).matches,
    () => true,
  );
  if (reduced || coarse) return <>{children}</>;
  return <LenisDriver>{children}</LenisDriver>;
}

export default SmoothScroll;
