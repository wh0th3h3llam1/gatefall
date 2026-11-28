'use client';

// LOCAL stand-in for Agent A's pinStages(el, count, onStage) helper (M7), same signature.
// When A's lands, Stages.tsx imports it instead and this file goes.
// Pins `el` at "top top" for (count - 1) viewport heights, scrubbed, snapping to the stages.
// onStage(i) fires when the active stage changes. Returns a cleanup that unpins and restores the DOM.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function pinStages(el: HTMLElement, count: number, onStage: (i: number) => void): () => void {
  let current = -1;
  const steps = Math.max(1, count - 1);
  const set = (p: number) => {
    const i = Math.min(count - 1, Math.max(0, Math.round(p * steps)));
    if (i !== current) {
      current = i;
      onStage(i);
    }
  };
  const st = ScrollTrigger.create({
    trigger: el,
    start: 'top top',
    end: () => `+=${steps * window.innerHeight}`,
    pin: true,
    pinSpacing: true,
    scrub: true,
    // before the story triggers, so they measure the page with this pin's spacing
    refreshPriority: 1,
    invalidateOnRefresh: true,
    snap: { snapTo: 1 / steps, duration: { min: 0.2, max: 0.5 }, delay: 0.08, ease: 'power2.inOut' },
    onUpdate: (self) => set(self.progress),
    onRefresh: (self) => set(self.progress),
    // entering again re-announces the stage (another section may have moved the camera meanwhile)
    onToggle: (self) => {
      if (!self.isActive) return;
      current = -1;
      set(self.progress);
    },
  });
  set(st.progress);
  return () => st.kill(true);
}
