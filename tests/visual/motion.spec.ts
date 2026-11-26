// T3 3D motion proof (project "motion": video on, 1440×900).
// Each test films one motion, saves the video, takes 6 screenshot frames into a contact sheet and
// checks that consecutive frames differ (the camera moved, marbles moved, gates flipped).
// Videos → <shotDir>/motion/<name>.webm; run `node tests/visual/contact-sheet.mjs --all <dir>` for
// ffmpeg contact sheets of the videos themselves.
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { TID } from '../support/app';
import { qaEnv } from '../support/env';
import { ready, shipBlocked, waiting } from '../support/features';
import { captureFrames, frameDiffs, shotDir, writeContactSheet } from '../support/frames';
import { settle } from '../support/guards';

/** Mean RGB delta below this between two frames means "nothing visibly moved". */
const MOVED = 0.5;

test.afterEach(async ({ page }, info) => {
  const video = page.video();
  if (!video || info.status === 'skipped') return; // fixme/skip: nothing was filmed
  await page.close();
  const slug = info.title.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 60);
  await video.saveAs(path.join(shotDir('motion'), `${slug}.webm`));
});

test('helpers self-test: frames, diffs and contact sheet on a known animation', async ({ page, browser }) => {
  // A local page with a moving box and a static box: proves the helpers detect motion and
  // write a sheet, independent of the app. No network.
  await page.setContent(`<!doctype html><style>
    body{margin:0;background:#0d2a1c;height:100vh}
    .m{position:absolute;top:40%;left:0;width:120px;height:120px;background:#f5d000;animation:x 3s linear infinite}
    @keyframes x{to{transform:translateX(1300px)}}
  </style><div class="m"></div>`);
  const frames = await captureFrames(page, 6, () => page.waitForTimeout(400), 'f');
  const diffs = await frameDiffs(browser, frames);
  const sheet = await writeContactSheet(browser, frames, shotDir('motion'), 'selftest', diffs);
  test.info().annotations.push({ type: 'diffs', description: diffs.map((d) => d.toFixed(2)).join(', ') });
  expect(diffs).toHaveLength(5);
  for (const d of diffs) expect(d, 'moving box is detected').toBeGreaterThan(MOVED);

  // and a static page reads as still
  await page.setContent('<body style="margin:0;background:#0d2a1c;height:100vh"></body>');
  const still = await frameDiffs(browser, await captureFrames(page, 3, () => page.waitForTimeout(100)));
  for (const d of still) expect(d, 'static page has ~0 delta').toBeLessThan(0.05);
  expect(sheet).toMatch(/selftest-contact-sheet\.png$/);
});

test('story scroll 0 → 100 % over 12 s: the camera moves between stations', async ({ page, browser }) => {
  test.fixme(!ready('story', 'scene'), waiting('story', 'scene'));
  test.setTimeout(60_000);
  await page.goto('/');
  await settle(page, 1_500);
  const height = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await page.mouse.move(720, 450);
  // 12 s total: 6 frames, 5 legs of 2.4 s each, wheel steps every 100 ms
  const steps = 24;
  const frames = await captureFrames(
    page,
    6,
    async () => {
      for (let s = 0; s < steps; s++) {
        await page.mouse.wheel(0, height / (5 * steps));
        await page.waitForTimeout(100);
      }
    },
    'scroll',
  );
  const diffs = await frameDiffs(browser, frames);
  await writeContactSheet(browser, frames, shotDir('motion'), 'story-scroll', diffs);
  for (const d of diffs) expect.soft(d, 'each leg shows visible change').toBeGreaterThan(MOVED);
});

test('game run: marbles move and gates flip', async ({ page, browser }) => {
  test.fixme(!ready('play', 'flagsmith', 'scene'), waiting('play', 'flagsmith', 'scene'));
  test.skip(!qaEnv().hasDevKey, 'needs the development key');
  test.setTimeout(90_000);
  await page.goto('/play?as=demo_near_miss');
  await settle(page);
  await page.getByTestId(TID.start).click();
  await page.waitForTimeout(1_500); // countdown
  let k = 0;
  const frames = await captureFrames(
    page,
    6,
    async () => {
      for (let s = 0; s < 6; s++) {
        await page.keyboard.press(k++ % 2 ? 'j' : 'f');
        await page.waitForTimeout(160);
      }
    },
    'run',
  );
  const diffs = await frameDiffs(browser, frames);
  await writeContactSheet(browser, frames, shotDir('motion'), 'game-run', diffs);
  for (const d of diffs) expect.soft(d, 'marbles/gates visibly change').toBeGreaterThan(MOVED);
});

test('ship: lever travels, towers seal', async ({ page, browser }) => {
  test.fixme(!ready('lab', 'api', 'scene'), waiting('lab', 'api', 'scene'));
  const blocked = shipBlocked(qaEnv().shipTargetsDev);
  test.fixme(blocked !== null, blocked ?? '');
  test.setTimeout(90_000);
  await page.goto('/lab?source=real');
  await settle(page, 1_500);
  const field = page.getByLabel(/passcode/i);
  await field.fill(qaEnv().operatorPasscode ?? '');
  await field.press('Enter');
  await page.getByTestId(TID.shipOpen).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /near miss/i }).check();
  await dialog.getByLabel(/type ship/i).fill('SHIP');
  await page.getByTestId(TID.shipConfirm).click();
  const frames = await captureFrames(page, 6, () => page.waitForTimeout(350), 'ship');
  const diffs = await frameDiffs(browser, frames);
  await writeContactSheet(browser, frames, shotDir('motion'), 'ship', diffs);
  expect(diffs.some((d) => d > MOVED), 'the lever / towers animate').toBe(true);
});
