'use client';

import { useEffect, type ReactNode } from 'react';
import { useGameStore } from '../game/store';
import { useSceneStore } from '../state/sceneStore';
import { IS_DEV_ENV } from './env';
import { flushOnHide, getDebugState, initFlagsmith } from './flagsmith';

declare global {
  interface Window {
    __gf?: {
      scene: Record<string, unknown> & { station: string; quality: string; drawCalls: number | null; mode: string; replay: unknown };
      flagsmith: ReturnType<typeof getDebugState>;
      game: { phase: string; score: number };
    };
  }
}

/** App-wide client setup: Flagsmith init, flush on hide, and the dev-only window.__gf hook. */
export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    initFlagsmith().catch(() => {
      /* the game still runs as scorecard; ensureIdentified reports the failure */
    });
    const stopFlush = flushOnHide();
    if (IS_DEV_ENV) {
      Object.defineProperty(window, '__gf', {
        configurable: true,
        get() {
          const scene = useSceneStore.getState();
          const game = useGameStore.getState();
          return {
            scene: {
              // A's Stage readout (drawCallsMax, triangles, resetMax, …); B's fields below win.
              ...((window as unknown as { __gfSceneStats?: Record<string, unknown> }).__gfSceneStats ?? {}),
              station: scene.station,
              quality: scene.quality,
              drawCalls: (window as unknown as { __gfDrawCalls?: number }).__gfDrawCalls ?? null,
              mode: scene.mode,
              replay: scene.replay,
              storyProgress: scene.storyProgress,
            },
            flagsmith: getDebugState(),
            game: { phase: game.phase, score: game.engine ? game.engine.snapshot.score : 0 },
          };
        },
      });
    }
    return () => {
      stopFlush();
      if (IS_DEV_ENV) delete window.__gf;
    };
  }, []);
  return <>{children}</>;
}
