// T1 smoke suite (06_AGENT_QA_DEMO.md). The merge gate: contracts §11 rule 3.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { TID, ROUTES, gf, installEndTiming, playRun, readEndTiming, sceneReplaySet } from '../support/app';
import { qaEnv, redact } from '../support/env';
import { ready, waiting } from '../support/features';
import { EVENTS_URL, IDENTIFY_URL, recordFlagsmith } from '../support/flagsmith';
import { attachGuards, settle } from '../support/guards';

const PROOF_DIR = path.resolve(__dirname, '..', '..', 'docs', 'proof', 'qa');
const EV_REPLAY = 'replay';
const EV_RUN_STARTED = 'run_started';
const EV_RUN_FINISHED = 'run_finished';
/** Flagsmith batches events every 10 s; allow two flush windows. */
const FLUSH_WAIT = 25_000;

test('guards self-test: a console error, a 404 and a failed request are all caught', async ({ page }) => {
  await page.goto('/'); // same origin as the app, so the 404 below is a real server response
  const guards = attachGuards(page);
  await page.evaluate(async () => {
    console.error('qa-guard-probe');
    await fetch('/__qa_missing_asset.png').catch(() => {});
    await fetch('http://127.0.0.1:9/qa-refused').catch(() => {});
  });
  await page.waitForTimeout(300);
  const kinds = guards.issues.map((i) => i.kind);
  expect(kinds).toContain('console');
  expect(kinds).toContain('http');
  expect(kinds).toContain('requestfailed');
});

test.describe('routes load clean', () => {
  for (const route of ROUTES) {
    test(`${route} has zero console errors and no failed requests`, async ({ page }) => {
      const guards = attachGuards(page);
      const res = await page.goto(route);
      expect(res?.status(), `${route} HTTP status`).toBe(200);
      await settle(page, 1_000);
      await expect(page.locator('#main')).toBeVisible();
      await expect(page.locator('h1').first()).toBeVisible();
      guards.expectClean(route);
    });
  }

  test('a client-side navigation / → /play → /lab stays clean', async ({ page }) => {
    const guards = attachGuards(page);
    await page.goto('/');
    await settle(page);
    for (const href of ['/play', '/lab']) {
      // Next 16 (cacheComponents) keeps the previous route mounted but hidden (React <Activity>),
      // so only a visible link belongs to the current page.
      const link = page.locator(`a[href="${href}"]`).filter({ visible: true }).first();
      if ((await link.count()) === 0) {
        test.info().annotations.push({ type: 'note', description: `no link to ${href} on the current page` });
        await page.goto(href);
      } else {
        await link.click();
        await page.waitForURL(`**${href}`);
      }
      await settle(page);
    }
    guards.expectClean('navigation');
  });
});

test.describe('/play gameplay and Flagsmith network proof', () => {
  test.beforeEach(() => {
    test.fixme(!ready('play', 'flagsmith'), waiting('play', 'flagsmith'));
    test.skip(!qaEnv().hasDevKey, 'No FLAGSMITH_ENV_KEY_DEV in .env.local: cannot run against development.');
  });

  test('keyboard run at ?speed=10: identify 200, exactly one replay per Play again', async ({ page }) => {
    test.setTimeout(120_000);
    const guards = attachGuards(page);
    const fs = recordFlagsmith(page);
    await page.goto('/play?as=demo_near_miss&speed=10');
    await settle(page);

    // idle → countdown → running → ended, F and J alternately
    const { startedAt, endedAt } = await playRun(page, { timeoutMs: 30_000 });
    // 45 s at 10× ≈ 4.5 s plus a 1.35 s countdown; allow generous slack for CI but far below real time
    expect(endedAt - startedAt, '?speed=10 makes the run take seconds, not 45 s').toBeLessThan(15_000);

    // identify: called on the first Start, 200, development key only
    expect(fs.identify.length, 'identify calls').toBeGreaterThanOrEqual(1);
    await expect.poll(() => fs.identify.every((c) => c.status === 200), { message: 'identify status 200' }).toBe(true);
    expect([...fs.envKeysSeen], 'every Flagsmith call uses the development key').toEqual(['development']);

    // end screen: Play again is focused and no replay has been sent yet
    const playAgain = page.getByTestId(TID.playAgain);
    await expect(playAgain).toBeVisible();
    await expect(playAgain).toBeFocused();
    await expect.poll(() => fs.count(EV_RUN_FINISHED), { timeout: FLUSH_WAIT }).toBe(1);
    expect(fs.count(EV_REPLAY), 'no replay before Play again').toBe(0);

    // exactly one replay per click
    await playAgain.click();
    await expect.poll(() => fs.count(EV_REPLAY), { timeout: FLUSH_WAIT, message: 'one replay event' }).toBe(1);
    expect(fs.count(EV_RUN_STARTED), 'run_started for run 1 and run 2').toBe(2);
    // and it stays one through the next flush window
    await page.waitForTimeout(11_000);
    expect(fs.count(EV_REPLAY), 'still exactly one replay').toBe(1);
    expect(fs.batches.every((b) => b.status !== null && b.status < 300), 'events batches accepted').toBe(true);

    const dbg = await gf(page);
    expect(dbg?.flagsmith?.envLabel).toBe('development');
    expect(dbg?.flagsmith?.exposed, 'exposure recorded at the first end screen').toBe(true);
    guards.expectClean('/play run');
  });

  test('keyboard auto-repeat on Play again does not send extra replays', async ({ page }) => {
    test.setTimeout(120_000);
    const fs = recordFlagsmith(page);
    await page.goto('/play?as=demo_control&speed=10');
    await playRun(page, { timeoutMs: 30_000 });
    const playAgain = page.getByTestId(TID.playAgain);
    await expect(playAgain).toBeFocused();
    // Hold Enter: Playwright sends repeat=true for a keydown of a key that is already down,
    // exactly like OS auto-repeat. Only the first keydown may count.
    await page.keyboard.down('Enter');
    for (let i = 0; i < 8; i++) {
      await page.waitForTimeout(40);
      await page.keyboard.down('Enter');
    }
    await page.keyboard.up('Enter');
    await expect.poll(() => fs.count(EV_REPLAY), { timeout: FLUSH_WAIT }).toBe(1);
    await page.waitForTimeout(11_000);
    expect(fs.count(EV_REPLAY)).toBe(1);
  });

  const arms = [
    { as: 'demo_control', variant: 'scorecard', caption: false, replay: false },
    { as: 'demo_near_miss', variant: 'near_miss', caption: true, replay: true },
  ] as const;
  const delays: Record<string, number> = {};

  for (const arm of arms) {
    test(`arm ${arm.variant} via ?as=${arm.as}`, async ({ page }) => {
      test.setTimeout(90_000);
      const guards = attachGuards(page);
      await installEndTiming(page);
      await page.goto(`/play?as=${arm.as}&speed=10`);
      await playRun(page, { timeoutMs: 30_000 });

      const dbg = await gf(page);
      expect(dbg?.flagsmith?.variant, 'served variant').toBe(arm.variant);
      await expect(page.getByTestId(TID.endscreen)).toBeVisible();
      await expect(page.getByTestId(TID.playAgain)).toBeVisible();
      if (arm.caption) {
        await expect(page.getByTestId(TID.variantCaption)).toBeVisible();
        await expect(page.getByTestId(TID.variantCaption)).toHaveText(/(Late by|too early|wrong way|Closest call)/);
      } else {
        await expect(page.getByTestId(TID.variantCaption)).toHaveCount(0);
      }
      expect(await sceneReplaySet(page), 'sceneStore.replay set only in near_miss').toBe(arm.replay);

      const t = await readEndTiming(page);
      expect(t.endedAt, 'phase ended observed').not.toBeNull();
      expect(t.playAgainVisibleAt, 'Play again visible observed').not.toBeNull();
      delays[arm.variant] = (t.playAgainVisibleAt as number) - (t.endedAt as number);
      test.info().annotations.push({ type: 'play-again-delay-ms', description: String(delays[arm.variant].toFixed(1)) });
      guards.expectClean(`/play ${arm.as}`);
    });
  }

  test('both arms show Play again at the same moment (±100 ms)', async () => {
    test.skip(
      delays.scorecard === undefined || delays.near_miss === undefined,
      'Needs both arm tests above to pass first (they run in order in the same worker).',
    );
    expect(Math.abs(delays.scorecard - delays.near_miss)).toBeLessThanOrEqual(100);
  });

  test('HAR proof of identify + events, keys redacted → docs/proof/qa/play.redacted.har', async ({ browser }, info) => {
    test.setTimeout(120_000);
    const rawHar = info.outputPath('play.raw.har'); // gitignored (*.har in test-results)
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      recordHar: { path: rawHar, urlFilter: /flagsmith\.com/, content: 'embed' },
    });
    const page = await context.newPage();
    const fs = recordFlagsmith(page);
    await page.goto('/play?as=demo_near_miss&speed=10');
    await playRun(page, { timeoutMs: 30_000 });
    await page.getByTestId(TID.playAgain).click();
    await expect.poll(() => fs.count(EV_REPLAY), { timeout: FLUSH_WAIT }).toBe(1);
    await context.close(); // writes the HAR

    const har = JSON.parse(readFileSync(rawHar, 'utf8'));
    const SENSITIVE = /^(x-environment-key|authorization|cookie|set-cookie)$/i;
    for (const entry of har.log.entries) {
      for (const h of [...entry.request.headers, ...entry.response.headers]) if (SENSITIVE.test(h.name)) h.value = '***';
      entry.request.cookies = [];
      entry.response.cookies = [];
    }
    const out = redact(JSON.stringify(har, null, 2));
    expect(out).not.toContain(qaEnv().devEnvKey ?? '\u0000never');
    expect(har.log.entries.some((e: { request: { url: string } }) => IDENTIFY_URL.test(e.request.url))).toBe(true);
    expect(har.log.entries.some((e: { request: { url: string } }) => EVENTS_URL.test(e.request.url))).toBe(true);
    mkdirSync(PROOF_DIR, { recursive: true });
    writeFileSync(path.join(PROOF_DIR, 'play.redacted.har'), out);
  });
});
