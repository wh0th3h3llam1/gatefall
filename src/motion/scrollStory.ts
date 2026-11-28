'use client';
// The story scroll: writes sceneStore.storyProgress (A owns the write). Owner: Agent A. UI_SPEC §7.
//
// useScrollStory(sectionRefs): one ScrollTrigger per section, scrub 0.8. Each section carries
//   data-station="hopper|gate|split|towers|lever"   the station the camera is at when the section starts
//   data-station-to="…"  (optional)                   the station it reaches when the section ends
//                                                    (default: the next ref's data-station; the last ref holds)
//   data-story-start / data-story-end (optional)     ScrollTrigger start/end (default "top center"/"bottom center",
//                                                    the first section starts "top top" so the page opens on it;
//                                                    use "top top"/"bottom bottom" on a sticky scene)
// storyProgress = stationIndex / 4 across STORY_ORDER, so 0 = hopper and 1 = lever.
// Reduced motion: no scrub smoothing; the rig cuts to the nearest station.
import { useEffect, type RefObject } from 'react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { STORY_ORDER } from '@/contracts/stations';
import type { Station } from '@/contracts/types';
import { useSceneStore } from '@/scene/deps';
import { isStageLocked, onStageUnlock } from './stageLock';
import { SCRUB } from './tokens';
import { prefersReducedMotion } from './useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

const LAST = STORY_ORDER.length - 1;
const indexOf = (s: string | undefined | null) => {
  const i = STORY_ORDER.indexOf(s as Station);
  return i < 0 ? null : i;
};

function writeProgress(p: number) {
  const v = Math.max(0, Math.min(1, p));
  if (Math.abs(useSceneStore.getState().storyProgress - v) > 1e-4) useSceneStore.setState({ storyProgress: v });
}

export function useScrollStory(sectionRefs: ReadonlyArray<RefObject<HTMLElement | null>>) {
  useEffect(() => {
    const els = sectionRefs.map((r) => r.current).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const reduced = prefersReducedMotion();
    // Only one section writes: the last one whose start the scroll has passed. So the tweens' initial renders
    // on refresh never fight, a scrub that finishes after its section has scrolled past still lands on its
    // end value, and a jump straight past several sections (anchor, scroll restore, a fast wheel) hands the
    // write to the section it lands in, which never toggled on the way.
    const trigs: (ScrollTrigger | undefined)[] = [];
    const syncs: (() => void)[] = [];
    const ownerNow = () => {
      let o = 0;
      trigs.forEach((t, j) => {
        if (t && t.scroll() >= t.start) o = j;
      });
      return o;
    };
    const ctx = gsap.context(() => {
      els.forEach((el, i) => {
        const from = indexOf(el.dataset.station);
        if (from === null) return;
        const nextEl = els[i + 1];
        const to = indexOf(el.dataset.stationTo) ?? (nextEl ? indexOf(nextEl.dataset.station) : null) ?? from;
        const proxy = { p: from / LAST };
        // a pinStages() section drives the camera by station while it is pinned
        const sync = () => {
          if (!isStageLocked() && ownerNow() === i) writeProgress(proxy.p);
        };
        syncs[i] = sync;
        const tween = gsap.to(proxy, {
          p: to / LAST,
          ease: 'none',
          scrollTrigger: {
            trigger: el,
            start: el.dataset.storyStart ?? (i === 0 ? 'top top' : 'top center'),
            end: el.dataset.storyEnd ?? 'bottom center',
            scrub: reduced ? true : SCRUB,
            invalidateOnRefresh: true,
            onUpdate: sync,
            onToggle: sync,
            onRefresh: sync,
          },
          onUpdate: sync,
        });
        trigs[i] = tween.scrollTrigger;
      });
    });
    writeProgress(0);
    // when a pinned stages section releases, the scrub takes the camera back (the rig moves there smoothly)
    const offUnlock = onStageUnlock(() => syncs[ownerNow()]?.());
    let alive = true;
    document.fonts?.ready.then(() => alive && ScrollTrigger.refresh());
    return () => {
      alive = false;
      offUnlock();
      ctx.revert();
    };
  }, [sectionRefs]);
}
