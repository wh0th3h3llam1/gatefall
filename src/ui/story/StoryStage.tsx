'use client';

// The story page's fixed, full-viewport canvas (UI_SPEC §2.1): A's Stage behind the chapters.
// `covered` pauses rendering while opaque chapters fill the viewport. Under reduced motion the camera
// cuts between stations, and a 200 ms crossfade (A's .station-cut) hides each cut.
import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { STORY_ORDER } from '../../contracts/stations';
import { StageOrPoster } from '../../scene/StageOrPoster';
import { useSceneStore } from '../../state/sceneStore';

export const useStoryStage = create<{ covered: boolean }>(() => ({ covered: false }));

function StationCut() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let last = '';
    return useSceneStore.subscribe((s) => {
      if (!s.reducedMotion) return;
      const near = STORY_ORDER[Math.round(s.storyProgress * (STORY_ORDER.length - 1))];
      const key = `${near}|${s.station}`;
      if (key === last) return;
      const first = last === '';
      last = key;
      const el = ref.current;
      if (!el || first) return;
      el.classList.remove('is-cutting');
      void el.offsetWidth; // restart the animation
      el.classList.add('is-cutting');
    });
  }, []);
  return <div ref={ref} className="station-cut" aria-hidden="true" />;
}

export function StoryStage() {
  const covered = useStoryStage((s) => s.covered);
  return (
    <div className="st-stage" aria-hidden="true">
      <StageOrPoster mode="story" covered={covered} />
      <StationCut />
    </div>
  );
}
