'use client';
// Pinned, scroll-driven stages. Owner: Agent A. B calls it from a story chapter (How it works).
//
//   useEffect(() => pinStages(ref.current!, 4, (i) => { setStage(i); sceneActions.setStation(SLIDER_STATIONS[i]); }), []);
//
// - Pins `el` at "top top" for count × scrollPerStage viewports, then releases. The pin is cut into `count`
//   equal slices, one per stage, so the last stage gets as much scroll as the others.
// - onStage(i): once on create (the current index), then once per change. i = floor(progress × count).
// - Snaps to the nearest stage when scrolling stops (through Lenis when it runs, so the two don't fight;
//   instant under reduced motion).
// - From the pin start until the section has scrolled fully off the top, the camera follows
//   sceneStore.station and useScrollStory's storyProgress writes pause (stageLock), so the last stage's
//   camera holds while its card leaves instead of flying back to the section's scroll station. Each station change is a ~0.9 s interruptible camera move (cameraRig); a crossfade cut under
//   reduced motion.
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { getLenis } from './SmoothScroll';
import { lockStages } from './stageLock';
import { prefersReducedMotion } from './useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

export interface PinStagesOptions {
  /** Viewport heights of scroll per stage step. Default 1. */
  scrollPerStage?: number;
}

const triggers = new WeakMap<HTMLElement, ScrollTrigger>();

function indexAt(progress: number, count: number) {
  return count <= 1 ? 0 : Math.max(0, Math.min(count - 1, Math.floor(progress * count)));
}

/** Where stage i rests: the pin start for the first stage (where the nav link lands), slice centres after. */
function restAt(i: number, count: number) {
  if (count <= 1 || i <= 0) return 0;
  return (Math.min(i, count - 1) + 0.5) / count;
}

/** Page y at which stage `i` of a pinStages() element is shown (for a keyboard or range control). */
export function stageScrollY(el: HTMLElement, count: number, i: number): number {
  const st = triggers.get(el);
  if (!st) return window.scrollY + el.getBoundingClientRect().top;
  return st.start + (st.end - st.start) * restAt(i, count);
}

function scrollToY(y: number) {
  const lenis = getLenis();
  if (prefersReducedMotion()) {
    if (lenis) lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
    return;
  }
  if (lenis) lenis.scrollTo(y, { duration: 0.6, easing: (t) => 1 - Math.pow(1 - t, 3), force: true });
  else window.scrollTo({ top: y, behavior: 'smooth' });
}

export function pinStages(
  el: HTMLElement,
  count: number,
  onStage: (index: number) => void,
  opts: PinStagesOptions = {},
): () => void {
  const per = opts.scrollPerStage ?? 1;
  let current = -1;
  let release: (() => void) | null = null;
  let snapping = false;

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
    end: () => `+=${Math.max(1, count) * per * window.innerHeight}`,
    pin: true,
    pinSpacing: true,
    anticipatePin: 1,
    invalidateOnRefresh: true,
    onUpdate: (self) => emit(self.progress),
    onRefresh: (self) => emit(self.progress),
  });
  triggers.set(el, st);
  // the camera lock: from the pin start until the released section has scrolled off the top
  const lock = ScrollTrigger.create({
    start: () => st.start,
    end: () => st.end + el.offsetHeight,
    invalidateOnRefresh: true,
    onToggle: (self) => {
      if (self.isActive) release ??= lockStages();
      else {
        release?.();
        release = null;
      }
    },
  });
  if (lock.isActive) release = lockStages();
  emit(st.progress);
  // the pin adds scroll height: triggers created before it (useScrollStory's) must re-measure
  const raf = requestAnimationFrame(() => ScrollTrigger.refresh());

  // snap to the nearest stage once scrolling settles inside the pin
  const onScrollEnd = () => {
    if (!st.isActive || snapping || count <= 1) return;
    const y = st.start + (st.end - st.start) * restAt(indexAt(st.progress, count), count);
    if (Math.abs(st.scroll() - y) < 2) return;
    snapping = true;
    scrollToY(y);
    // scrollEnd fires again when the snap lands; let that one through without re-snapping
    window.setTimeout(() => (snapping = false), 700);
  };
  ScrollTrigger.addEventListener('scrollEnd', onScrollEnd);

  return () => {
    cancelAnimationFrame(raf);
    ScrollTrigger.removeEventListener('scrollEnd', onScrollEnd);
    triggers.delete(el);
    lock.kill();
    st.kill();
    release?.();
    release = null;
  };
}
