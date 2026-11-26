// T3 screenshot matrix. Runs in projects desktop, desktop-1280, tablet, phone, reduced, nowebgl, lowgpu.
// Output: docs/qa/round-N/<project>/*.png with GF_QA_ROUND=N, else test-results/visual/ (scratch).
// These are capture tests, not pixel baselines: the 3D scene animates, so a human (E) reads every
// image and writes docs/qa/round-N/REPORT.md. Each capture asserts only what must hold everywhere.
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { TID, playRun } from '../support/app';
import { qaEnv } from '../support/env';
import { ready, waiting } from '../support/features';
import { shotDir } from '../support/frames';
import { settle } from '../support/guards';

async function shot(page: Page, name: string, fullPage = true) {
  const dir = shotDir(test.info().project.name);
  const file = path.join(dir, `${name}.png`);
  await page.screenshot({ path: file, fullPage, animations: 'allow' });
  await test.info().attach(name, { path: file, contentType: 'image/png' });
}

/** No horizontal page scroll at any width (UI_SPEC: phone layout must fit). */
async function expectNoHorizontalScroll(page: Page) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(over, 'horizontal overflow in px').toBeLessThanOrEqual(1);
}

test.describe('routes', () => {
  for (const [route, name] of [
    ['/', 'home'],
    ['/play', 'play'],
    ['/lab', 'lab'],
  ] as const) {
    test(`${route} full page`, async ({ page }) => {
      await page.goto(route);
      await settle(page, 1_200);
      await expectNoHorizontalScroll(page);
      await shot(page, `${name}-full`);
      await shot(page, `${name}-viewport`, false);
    });
  }
});

test.describe('/ story sections', () => {
  test.beforeEach(() => test.fixme(!ready('story'), waiting('story')));

  test('each section at this width; headlines ≤ 2 lines', async ({ page }) => {
    await page.goto('/');
    await settle(page, 1_200);
    const sections = page.locator('main [data-ink]');
    const n = await sections.count();
    expect(n, 'UI_SPEC §2.1 has 7 sections').toBeGreaterThanOrEqual(7);
    for (let i = 0; i < n; i++) {
      const s = sections.nth(i);
      await s.scrollIntoViewIfNeeded();
      await page.waitForTimeout(700); // let ScrollTrigger and the camera settle
      const id = (await s.getAttribute('id')) ?? `section-${i + 1}`;
      const file = path.join(shotDir(test.info().project.name), `home-${String(i + 1).padStart(2, '0')}-${id}.png`);
      await s.screenshot({ path: file, animations: 'allow' });
      await test.info().attach(id, { path: file, contentType: 'image/png' });
      // UI_SPEC §10: headlines ≤ 2 lines at every width
      for (const h of await s.locator('h1, h2').all()) {
        const lines = await h.evaluate((el) => {
          const lh = parseFloat(getComputedStyle(el).lineHeight) || parseFloat(getComputedStyle(el).fontSize) * 1.2;
          return Math.round(el.getBoundingClientRect().height / lh);
        });
        expect.soft(lines, `${id}: "${(await h.innerText()).slice(0, 40)}" line count`).toBeLessThanOrEqual(2);
      }
    }
  });
});

test.describe('/play states', () => {
  test.beforeEach(() => {
    test.fixme(!ready('play', 'flagsmith'), waiting('play', 'flagsmith'));
    test.skip(!qaEnv().hasDevKey, 'needs the development key');
  });

  test('idle, running at ~10 s, end screen per arm', async ({ page }) => {
    test.setTimeout(150_000);
    for (const arm of ['demo_control', 'demo_near_miss'] as const) {
      await page.goto(`/play?as=${arm}`);
      await settle(page);
      if (arm === 'demo_control') await shot(page, 'play-idle', false);
      await page.getByTestId(TID.start).click();
      if (arm === 'demo_control') {
        // real time: 1.35 s countdown + 10 s of play
        for (let i = 0; i < 46; i++) {
          await page.keyboard.press(i % 2 ? 'j' : 'f');
          await page.waitForTimeout(250);
        }
        await shot(page, 'play-running-10s', false);
      }
      await page.goto(`/play?as=${arm}&speed=10`);
      await playRun(page, { timeoutMs: 30_000 });
      await page.waitForTimeout(arm === 'demo_near_miss' ? 1_500 : 400); // let the slide-in / replay start
      await shot(page, `play-end-${arm.replace('demo_', '')}`, false);
    }
  });
});

test.describe('/lab states', () => {
  test.beforeEach(() => test.fixme(!ready('lab', 'api'), waiting('lab', 'api')));

  test('computed (sim, real data)', async ({ page }) => {
    await page.goto('/lab?source=sim');
    await settle(page, 1_500);
    await shot(page, 'lab-computed-sim', false);
  });

  test('empty (results null) — MOCKED response, labelled in the file name', async ({ page }) => {
    await page.route('**/api/lab/results**', async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      body.results = null;
      body.exposures = [
        { key: 'control', count: 0 },
        { key: 'near_miss', count: 0 },
      ];
      body.error = { code: 'NOT_COMPUTED', message: 'Results are not computed yet.' };
      await route.fulfill({ response: res, json: body });
    });
    await page.goto('/lab?source=real');
    await settle(page, 1_500);
    await shot(page, 'lab-empty-MOCKED', false);
  });

  test('error (API blocked)', async ({ page }) => {
    await page.route('**/api/lab/**', (route) => route.fulfill({ status: 503, json: { error: 'blocked by QA' } }));
    await page.goto('/lab?source=real');
    await settle(page, 1_500);
    await expect(page.getByRole('alert').or(page.getByText(/couldn.t|error|try again/i)).first()).toBeVisible();
    await shot(page, 'lab-error', false);
  });

  test('shipped — MOCKED completed experiment, labelled in the file name', async ({ page }) => {
    await page.route('**/api/lab/results**', async (route) => {
      const res = await route.fetch();
      const body = await res.json();
      if (body.experiment) {
        body.experiment.status = 'completed';
        body.experiment.rolloutDecision = 'variant';
        body.experiment.endedAt = new Date().toISOString();
      }
      await route.fulfill({ response: res, json: body });
    });
    await page.goto('/lab?source=sim');
    await settle(page, 1_500);
    await shot(page, 'lab-shipped-MOCKED', false);
  });
});
