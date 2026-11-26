'use client';

// Story-page wiring with no markup of its own:
// - runs the page's engine in attract mode (the scene and the hero's 2D view read its snapshot)
// - sceneStore.mode = 'story'; attract = true while the hero or How it works is in view
// - station follows the section in view (data-station); nav ink follows data-ink
import { useEffect } from 'react';
import { startLoop } from '../../game/loop';
import { initGameStore } from '../../game/store';
import { sceneActions, useSceneStore } from '../../state/sceneStore';
import type { Station } from '../../contracts/types';

export function StoryRuntime() {
  useEffect(() => {
    const engine = initGameStore();
    engine.startAttract();
    sceneActions.setMode('story');
    sceneActions.setReplay(null);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stopLoop: (() => void) | null = null;
    if (reduced) {
      // a still frame: let the machine fill, then hold
      for (let i = 0; i < 60 * 6; i++) engine.tick(1 / 60);
    } else stopLoop = startLoop(engine);

    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-ink]:not([data-nav])'));
    const visible = new Map<Element, number>();
    const nav = document.querySelector<HTMLElement>('[data-nav]');
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target, e.isIntersecting ? e.intersectionRatio : 0);
        // the section under the nav sets its ink
        const underNav = sections.find((s) => {
          const r = s.getBoundingClientRect();
          return r.top <= 40 && r.bottom > 40;
        });
        if (nav && underNav) nav.dataset.ink = underNav.dataset.ink;
        // the section holding most of the viewport sets the station and attract
        let best: HTMLElement | null = null;
        let bestRatio = 0;
        for (const s of sections) {
          const ratio = visible.get(s) ?? 0;
          if (ratio > bestRatio) {
            bestRatio = ratio;
            best = s;
          }
        }
        if (best) {
          const st = best.dataset.station as Station | undefined;
          if (st && st !== useSceneStore.getState().station) sceneActions.setStation(st);
          sceneActions.setAttract(best.dataset.attract === 'true');
        }
      },
      { threshold: [0, 0.15, 0.3, 0.5, 0.7, 1] },
    );
    sections.forEach((s) => io.observe(s));
    const onScroll = () => {
      const underNav = sections.find((s) => {
        const r = s.getBoundingClientRect();
        return r.top <= 40 && r.bottom > 40;
      });
      if (nav && underNav && nav.dataset.ink !== underNav.dataset.ink) nav.dataset.ink = underNav.dataset.ink;
    };
    window.addEventListener('scroll', onScroll, { passive: true });

    return () => {
      stopLoop?.();
      io.disconnect();
      window.removeEventListener('scroll', onScroll);
      engine.stop();
      sceneActions.setAttract(false);
    };
  }, []);
  return null;
}
