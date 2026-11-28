'use client';

// LOCAL STAND-IN for Agent A's src/motion/pinStages.ts (lands in A's M7 commit). Same exports and
// signatures, so at merge Stages.tsx changes one import ('./pinStages' → '@/motion/pinStages') and
// this file goes. A's version also takes the stage lock (useScrollStory pauses while pinned); here
// the How it works section holds storyProgress itself (data-station-to="gate"), so no lock is needed.
//
// - Pins `el` at "top top" for (count − 1) × scrollPerStage viewports, then releases.
// - onStage(i) once on create, then once per change (and again on re-entering the pin).
// - Snaps to the nearest stage (ScrollTrigger snap here; A's version snaps through Lenis).
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export interface PinStagesOptions {
  /** Viewport heights of scroll per stage step. Default 1. */
  scrollPerStage?: number;
}

const triggers = new WeakMap<HTMLElement, ScrollTrigger>();

function indexAt(progress: number, count: number) {
  return count <= 1 ? 0 : Math.max(0, Math.min(count - 1, Math.round(progress * (count - 1))));
}

/** Page y at which stage `i` of a pinStages() element is shown (for the step buttons). */
export function stageScrollY(el: HTMLElement, count: number, i: number): number {
  const st = triggers.get(el);
  if (!st) return window.scrollY + el.getBoundingClientRect().top;
  return st.start + (st.end - st.start) * (count <= 1 ? 0 : Math.max(0, Math.min(1, i / (count - 1))));
}

export function pinStages(el: HTMLElement, count: number, onStage: (index: number) => void, opts: PinStagesOptions = {}): () => void {
  const per = opts.scrollPerStage ?? 1;
  let current = -1;
  const emit = (p: number) => {
    const i = indexAt(p, count);
    if (i !== current) {
      current = i;
      onStage(i);
    }
  };
  const st = ScrollTrigger.create({
    trigger: el,
    start: 'top top',
    end: () => `+=${Math.max(1, count - 1) * per * window.innerHeight}`,
    pin: true,
    pinSpacing: true,
    // before the story triggers, so they measure the page with this pin's spacing
    refreshPriority: 1,
    invalidateOnRefresh: true,
    snap: count > 1 ? { snapTo: 1 / (count - 1), duration: { min: 0.2, max: 0.5 }, delay: 0.08, ease: 'power2.inOut' } : undefined,
    onUpdate: (self) => emit(self.progress),
    onRefresh: (self) => emit(self.progress),
    // re-entering re-announces the stage (another section may have moved the camera meanwhile)
    onToggle: (self) => {
      if (!self.isActive) return;
      current = -1;
      emit(self.progress);
    },
  });
  triggers.set(el, st);
  emit(st.progress);
  const raf = requestAnimationFrame(() => ScrollTrigger.refresh());

  return () => {
    cancelAnimationFrame(raf);
    triggers.delete(el);
    st.kill(true);
  };
}
