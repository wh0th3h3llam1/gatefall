// M7 demo mode (Agent B): /play?demo=1 runs the whole experiment loop by itself.
// Works with the stubbed demo client (src/ui/demo/_demoStub.ts) and with D's real one.
// The guard that matters most: the page's main Flagsmith client is never identified, exposed or
// tracked in demo mode, so real players' experiment stays clean.
import { expect, test } from '@playwright/test';
import { attachGuards } from '../support/guards';

const STEPS = ['New player', 'Run starts', 'Run ends', 'End screen', 'Plays again', 'Results'];

test('the demo plays a run, shows the end screen, plays again and shows the results', async ({ page }) => {
  test.setTimeout(150_000);
  const guards = attachGuards(page);
  await page.goto('/play?demo=1&stubSpeed=6&stubArm=near_miss');
  const demo = page.getByTestId('demo');
  await expect(demo).toBeVisible();
  await expect(page.getByTestId('demo-tag')).toContainText('Development environment, simulated players');
  await expect(page.getByTestId('demo-drawer')).toContainText('Flagsmith calls, as they happen');

  const seen: string[] = [];
  const record = async () => {
    const s = (await page.getByTestId('demo-step').textContent())?.trim();
    if (s && seen[seen.length - 1] !== s) seen.push(s);
  };

  // pause holds the step; resume carries on
  for (let i = 0; i < 80 && seen[seen.length - 1] !== 'Run starts'; i++) {
    await record();
    await page.waitForTimeout(100);
  }
  await expect(page.getByTestId('demo-step')).toHaveText('Run starts');
  await page.getByTestId('demo-pause').click();
  await expect(page.getByTestId('demo-pause')).toHaveAttribute('aria-pressed', 'true');
  const score = await page.evaluate(() => (window as unknown as { __gf?: { game?: { score: number } } }).__gf?.game?.score);
  await page.waitForTimeout(1_500);
  expect(await page.evaluate(() => (window as unknown as { __gf?: { game?: { score: number } } }).__gf?.game?.score)).toBe(score);
  await page.getByTestId('demo-pause').click();

  // skip through the runs; the end screen holds about 3 s on its own
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline && !(await page.getByTestId('demo-results').count())) {
    await record();
    const step = await demo.getAttribute('data-step');
    if (step === 'start' || step === 'again') await page.getByTestId('demo-skip').click().catch(() => {});
    await page.waitForTimeout(250);
  }
  await record();
  await expect(page.getByTestId('demo-results')).toBeVisible();
  for (const s of ['New player', 'Run starts', 'End screen', 'Plays again', 'Results']) expect(seen).toContain(s);
  expect(seen.indexOf('End screen')).toBeLessThan(seen.indexOf('Plays again'));
  expect(STEPS).toEqual(expect.arrayContaining(seen));

  // the calls, in order
  const calls = await page.locator('[data-testid=demo-call] code').allTextContents();
  const idx = (re: RegExp) => calls.findIndex((c) => re.test(c));
  // the real client logs init() first; the stub starts at identify()
  expect(idx(/^identify\(/)).toBeGreaterThanOrEqual(0);
  expect(idx(/^identify\(/)).toBeLessThanOrEqual(1);
  expect(idx(/run_started/)).toBeGreaterThan(idx(/^identify\(/));
  expect(idx(/run_finished/)).toBeGreaterThan(idx(/run_started/));
  expect(idx(/getExperimentFlag\("end_screen"\)/)).toBeGreaterThan(idx(/run_finished/));
  expect(idx(/trackEvent\("replay"\)/)).toBeGreaterThan(idx(/getExperimentFlag/));
  expect(idx(/results/)).toBe(calls.length - 1);

  await expect(page.getByTestId('demo-results').getByRole('link', { name: 'Open the lab' })).toBeVisible();
  await expect(page.getByTestId('demo-run-again')).toBeVisible();

  // the main client stayed out of it
  const fs = await page.evaluate(() => (window as unknown as { __gf?: { flagsmith?: { identity: string | null; exposed: boolean; queued: number } } }).__gf?.flagsmith);
  expect(fs?.identity ?? null).toBeNull();
  expect(fs?.exposed ?? false).toBe(false);
  expect(fs?.queued ?? 0).toBe(0);
  expect(guards.issues).toEqual([]);

  // Run again starts a new player
  await page.getByTestId('demo-run-again').click();
  await expect(page.getByTestId('demo-step')).toHaveText(/New player|Run starts/);
});

test('phones: the calls drawer is a bottom sheet', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto('/play?demo=1&stubSpeed=6');
  const drawer = page.getByTestId('demo-drawer');
  await expect(drawer).toBeVisible();
  const box = await drawer.boundingBox();
  expect(box!.y + box!.height).toBeGreaterThan(800);
  await drawer.getByRole('button', { name: /Flagsmith calls/ }).click();
  await expect(drawer).toHaveAttribute('data-open', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await ctx.close();
});
