'use client';

// Story-page wiring with no markup of its own:
// - runs the page's engine (attract mode); A's Stage renders its snapshot
// - A's useScrollStory drives the camera through hopper → gate → split → towers → lever
//   from the [data-story-section] chapters (data-station / data-station-to)
// - A's reveal() for section entrances
// - sceneStore.mode = 'story'; attract while the hero or How it works is in view
// - nav ink follows data-ink; `covered` pauses the canvas behind opaque chapters
import { createRef, useEffect, useLayoutEffect, useMemo } from 'react';
import { startLoop } from '../../game/loop';
import { initGameStore } from '../../game/store';
import { reveal } from '../../motion/reveal';
import { useScrollStory } from '../../motion/scrollStory';
import { sceneActions } from '../../state/sceneStore';
import { useStoryStage } from './StoryStage';

const STORY_SECTIONS = 5;

export function StoryRuntime() {
  const refs = useMemo(() => Array.from({ length: STORY_SECTIONS }, () => createRef<HTMLElement>()), []);
  useLayoutEffect(() => {
    const els = document.querySelectorAll<HTMLElement>('[data-story-section]');
    els.forEach((el, i) => {
      if (i < refs.length) (refs[i] as { current: HTMLElement | null }).current = el;
    });
  }, [refs]);
  useScrollStory(refs);

  useEffect(() => {
    const engine = initGameStore();
    engine.startAttract();
    sceneActions.setMode('story');
    sceneActions.setReplay(null);
    sceneActions.setStation('hopper');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let stopLoop: (() => void) | null = null;
    if (reduced) {
      // a still frame: let the machine fill, then hold
      for (let i = 0; i < 60 * 6; i++) engine.tick(1 / 60);
    } else stopLoop = startLoop(engine);

    const main = document.getElementById('main');
    const stopReveal = reveal(main);
    const stopRevealFoot = reveal(document.querySelector('footer'));

    const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-ink]:not([data-nav])'));
    const nav = document.querySelector<HTMLElement>('[data-nav]');
    const update = () => {
      const vh = window.innerHeight;
      const underNav = sections.find((s) => {
        const r = s.getBoundingClientRect();
        return r.top <= 40 && r.bottom > 40;
      });
      if (nav && underNav && nav.dataset.ink !== underNav.dataset.ink) nav.dataset.ink = underNav.dataset.ink;
      let attract = false;
      let covered = true;
      for (const s of sections) {
        const r = s.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= vh) continue;
        if (s.dataset.attract === 'true') attract = true;
        if (s.dataset.opaque !== 'true') covered = false;
      }
      sceneActions.setAttract(attract);
      if (useStoryStage.getState().covered !== covered) useStoryStage.setState({ covered });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);

    return () => {
      stopLoop?.();
      stopReveal();
      stopRevealFoot();
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
      engine.stop();
      sceneActions.setAttract(false);
      useStoryStage.setState({ covered: false });
    };
  }, []);
  return null;
}
