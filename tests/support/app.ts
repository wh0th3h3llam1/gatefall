// Contract selectors and dev hooks. Owner: Agent E.
// Test ids come from 03_AGENT_FRONTEND.md "Handoff" (B) and 02 "Tests" (A: `stage`).
// window.__gf comes from 01_SHARED_CONTRACTS.md §10 (development builds only).
import { expect, type Page } from '@playwright/test';

export const TID = {
  gateA: 'gate-A',
  gateB: 'gate-B',
  start: 'start',
  playAgain: 'play-again',
  endscreen: 'endscreen',
  variantCaption: 'variant-caption',
  labSourceReal: 'lab-source-real',
  labSourceSim: 'lab-source-sim',
  proofOpen: 'proof-open',
  shipOpen: 'ship-open',
  shipConfirm: 'ship-confirm',
  stage: 'stage',
} as const;

export const ROUTES = ['/', '/play', '/lab'] as const;

export type GamePhase = 'idle' | 'countdown' | 'running' | 'ended';
export interface GfDebug {
  scene?: { station?: string; quality?: 'high' | 'low'; drawCalls?: number; replay?: unknown };
  flagsmith?: {
    identity: string | null;
    variant: 'scorecard' | 'near_miss' | null;
    envLabel: string;
    exposed: boolean;
    lastFlushAt: number | null;
    queued: number;
  };
  game?: { phase: GamePhase; score: number };
}

export async function gf(page: Page): Promise<GfDebug | null> {
  return page.evaluate(() => (window as unknown as { __gf?: unknown }).__gf ?? null) as Promise<GfDebug | null>;
}

/**
 * Whether the near-miss replay is set in sceneStore. The contract exposes sceneStore only to the
 * scene, so this reads `window.__gf.scene.replay` (requested from B in PROGRESS.md). Throws if the
 * hook is missing so the gap is visible instead of silently passing.
 */
export async function sceneReplaySet(page: Page): Promise<boolean> {
  const v = await page.evaluate(() => {
    const g = (window as unknown as { __gf?: { scene?: Record<string, unknown> } }).__gf;
    if (!g?.scene || !('replay' in g.scene)) return 'MISSING';
    return g.scene.replay != null;
  });
  if (v === 'MISSING') throw new Error('window.__gf.scene.replay is not exposed (contract change request in PROGRESS.md).');
  return v;
}

/**
 * Starts a run from /play and alternates F and J until the end screen shows.
 * With ?speed=10 a 45 s run takes about 5 s; the timeout allows one real-time run.
 */
export async function playRun(page: Page, opts: { timeoutMs?: number } = {}): Promise<{ startedAt: number; endedAt: number }> {
  const start = page.getByTestId(TID.start);
  await expect(start).toBeVisible();
  await start.click();
  const startedAt = Date.now();
  const end = page.getByTestId(TID.endscreen);
  const deadline = startedAt + (opts.timeoutMs ?? 70_000);
  let i = 0;
  while (!(await end.isVisible())) {
    if (Date.now() > deadline) throw new Error('playRun: the end screen did not appear in time');
    await page.keyboard.press(i++ % 2 ? 'j' : 'f');
    await page.waitForTimeout(90);
  }
  return { startedAt, endedAt: Date.now() };
}

/**
 * Installs a rAF sampler (before any page script) that records, in page time:
 *  - endedAt: first frame where window.__gf.game.phase === 'ended'
 *  - playAgainVisibleAt: first frame where [data-testid=play-again] is visible (checkVisibility with
 *    opacity) — so both arms can be compared to ±100 ms.
 * Read it with readEndTiming().
 */
export async function installEndTiming(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as {
      __qaEnd: { endedAt: number | null; playAgainVisibleAt: number | null };
      __gf?: { game?: { phase?: string } };
    };
    w.__qaEnd = { endedAt: null, playAgainVisibleAt: null };
    const tick = () => {
      const now = performance.now();
      if (w.__qaEnd.endedAt === null && w.__gf?.game?.phase === 'ended') w.__qaEnd.endedAt = now;
      if (w.__qaEnd.playAgainVisibleAt === null) {
        const el = document.querySelector('[data-testid="play-again"]') as HTMLElement | null;
        if (el && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) {
          w.__qaEnd.playAgainVisibleAt = now;
        }
      }
      if (w.__qaEnd.playAgainVisibleAt === null || w.__qaEnd.endedAt === null) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

export async function readEndTiming(page: Page): Promise<{ endedAt: number | null; playAgainVisibleAt: number | null }> {
  return page.evaluate(() => (window as unknown as { __qaEnd: { endedAt: number | null; playAgainVisibleAt: number | null } }).__qaEnd);
}
