'use client';
// Smooth scroll: Lenis driven by the GSAP ticker, feeding ScrollTrigger. Owner: Agent A. UI_SPEC §7.
// Mounted by B in app/layout.tsx on "/" only. Off for (pointer: coarse) and reduced motion: native scroll.
import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { ReactLenis, type LenisRef } from 'lenis/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { LENIS_LERP } from './tokens';
import { useReducedMotion } from './useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

const COARSE = '(pointer: coarse)';
function subscribeCoarse(cb: () => void) {
  const mq = window.matchMedia(COARSE);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

function LenisDriver({ children }: { children: ReactNode }) {
  const ref = useRef<LenisRef>(null);
  useEffect(() => {
    const lenis = ref.current?.lenis;
    if (!lenis) return;
    const update = (time: number) => lenis.raf(time * 1000);
    const onScroll = () => ScrollTrigger.update();
    lenis.on('scroll', onScroll);
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);
    return () => {
      gsap.ticker.remove(update);
      lenis.off('scroll', onScroll);
    };
  }, []);
  return (
    <ReactLenis root options={{ lerp: LENIS_LERP, autoRaf: false, anchors: true }} ref={ref}>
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
