// A's scene acceptance (02 "Tests" + "Acceptance"). Runs in every visual project; checks adapt to it:
// nowebgl → poster fallback; lowgpu → low-tier budget; reduced → no camera flight.
import { expect, test } from '@playwright/test';
import { TID, gf } from '../support/app';
import { ready, waiting } from '../support/features';
import { settle } from '../support/guards';

test.beforeEach(() => test.fixme(!ready('scene'), waiting('scene')));

const STORY_ORDER = ['hopper', 'gate', 'split', 'towers', 'lever'];

test('stage present; WebGL canvas or poster fallback', async ({ page }) => {
  await page.goto('/');
  await settle(page, 1_500);
  const stage = page.getByTestId(TID.stage);
  await expect(stage).toBeAttached();
  const hasWebgl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  });
  if (test.info().project.name === 'nowebgl') {
    expect(hasWebgl, 'project disables WebGL').toBe(false);
    // 02 Acceptance: poster fallback works with WebGL disabled (public/poster.webp)
    await expect(stage.locator('img[src*="poster"], picture img').first()).toBeVisible();
  } else {
    await expect(stage.locator('canvas')).toBeVisible();
  }
});

test('draw calls within budget (≤ 120 high, ≤ 70 low)', async ({ page }) => {
  test.skip(test.info().project.name === 'nowebgl', 'no WebGL');
  await page.goto('/');
  await settle(page, 2_500);
  const scene = (await gf(page))?.scene;
  expect(scene, 'window.__gf.scene (development builds)').toBeTruthy();
  const budget = scene!.quality === 'low' ? 70 : 120;
  expect(scene!.drawCalls).toBeGreaterThan(0);
  expect(scene!.drawCalls).toBeLessThanOrEqual(budget);
  test.info().annotations.push({ type: 'draw-calls', description: `${scene!.drawCalls} (${scene!.quality})` });
});

test('story scroll visits hopper → gate → split → towers → lever, and back', async ({ page }) => {
  test.skip(test.info().project.name === 'nowebgl', 'no WebGL');
  test.setTimeout(60_000);
  await page.goto('/');
  await settle(page, 1_500);
  const seen: string[] = [];
  const record = async () => {
    const s = (await gf(page))?.scene?.station;
    if (s && seen.at(-1) !== s) seen.push(s);
  };
  const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.mouse.move(720, 450);
  for (let y = 0; y < height; y += 300) {
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(120);
    await record();
  }
  const forward = seen.filter((s) => STORY_ORDER.includes(s));
  expect(forward, 'stations in order (no jumps backwards)').toEqual(STORY_ORDER.filter((s) => forward.includes(s)));
  expect(new Set(forward).size, 'all five stations').toBe(5);
  // reverse scroll returns to the hopper
  await page.mouse.wheel(0, -height - 1000);
  await page.waitForTimeout(1_500);
  await expect.poll(async () => (await gf(page))?.scene?.station).toBe('hopper');
});

test('reduced motion: content complete, no Lenis smooth scroll', async ({ page }) => {
  test.skip(test.info().project.name !== 'reduced', 'reduced project only');
  await page.goto('/');
  await settle(page, 1_000);
  const lenis = await page.evaluate(() => document.documentElement.classList.contains('lenis-smooth'));
  expect(lenis, 'Lenis disabled').toBe(false);
  await expect(page.locator('main [data-ink]')).toHaveCount(7);
});
