// M7 story page (Agent B): hero copy, How it works pinned on scroll, the reduced-motion stacked
// fallback, the site_banner and the demo_mode switch. Runs in the smoke project (1440×900).
import { expect, test, type Page } from '@playwright/test';
import { attachGuards, settle } from '../support/guards';

const HERO_TITLE = 'A marble game that runs a real A/B test on Flagsmith.';
const HERO_SUB = 'Flagsmith picks which end screen each player sees. We count who plays again, then ship the winner.';
const STAGES = ['The flag', 'The metric', 'The split', 'The ship'];

const stubInUse = (page: Page) =>
  page.waitForFunction(() => '__gfStubRemote' in window, null, { timeout: 10_000 }).then(() => true, () => false);

const current = (page: Page) => page.locator('[data-testid=stage-list] [aria-current=step]');

test.describe('hero', () => {
  test('says what gatefall is in two lines, with one action per intent', async ({ page }) => {
    const guards = attachGuards(page);
    await page.goto('/');
    await settle(page, 800);
    const h1 = page.locator('h1');
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(HERO_TITLE);
    const lines = await h1.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
    expect(lines, 'hero headline lines').toBeLessThanOrEqual(2);
    await expect(page.getByTestId('hero-sub')).toHaveText(HERO_SUB);
    expect(HERO_SUB.split(/\s+/).length).toBeLessThanOrEqual(20);
    const hero = page.locator('.st-hero');
    await expect(hero.getByTestId('run-demo')).toHaveAttribute('href', '/play?demo=1');
    await expect(hero.getByTestId('play-run')).toHaveAttribute('href', '/play');
    // nav: wordmark, three links, one action, on one line
    const nav = page.locator('.st-nav');
    await expect(nav.getByRole('link', { name: 'How it works' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Live results' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Lab' })).toBeVisible();
    expect((await nav.boundingBox())!.height).toBeLessThanOrEqual(64);
    expect(guards.issues).toEqual([]);
  });

  test('no em dashes and no "Stage N" labels anywhere visible', async ({ page }) => {
    await page.goto('/');
    await settle(page, 800);
    const text = await page.locator('body').innerText();
    expect(text).not.toContain('—');
    expect(text).not.toMatch(/\bStage \d/);
  });
});

test.describe('How it works', () => {
  test('pins and walks the four stages on scroll; the steps scroll to their stage', async ({ page }) => {
    await page.goto('/');
    await settle(page, 800);
    const section = page.getByTestId('stages');
    await expect(section).toHaveAttribute('data-mode', 'pin');
    await expect(page.locator('#how-it-works input[type=range]')).toHaveCount(0);

    // scroll the section to the top: stage one
    // through the nav link, as a visitor would (a native scrollIntoView would desync Lenis)
    await page.locator('.st-nav').getByRole('link', { name: 'How it works' }).click();
    await page.waitForTimeout(1_800);
    await expect(current(page)).toHaveText(STAGES[0], { timeout: 5_000 });
    const pin = section.locator('.st-stages-pin');
    expect(Math.abs(await pin.evaluate((el) => el.getBoundingClientRect().top))).toBeLessThan(4);

    // a viewport of scroll moves on a stage, and the section stays pinned
    const seen = new Set<string>([STAGES[0]]);
    await page.mouse.move(720, 450);
    for (let i = 0; i < 8 && seen.size < 4; i++) {
      await page.mouse.wheel(0, 450);
      await page.waitForTimeout(900);
      const c = (await current(page).textContent())?.trim();
      if (c) seen.add(c);
      if (seen.size < 4) {
        const pinnedTop = await pin.evaluate((el) => el.getBoundingClientRect().top);
        expect(Math.abs(pinnedTop), 'the section stays pinned at the top').toBeLessThan(4);
      }
    }
    expect([...seen].sort()).toEqual([...STAGES].sort());
    await expect(page.getByTestId('flagsmith-card')).toContainText('In Flagsmith');

    // clicking a step scrolls to it and moves the camera station
    await page.locator('[data-testid=stage-list] button', { hasText: 'The metric' }).click();
    await expect(current(page)).toHaveText('The metric', { timeout: 5_000 });
    await expect(page.getByTestId('flagsmith-card')).toContainText('trackEvent("replay")');
    await expect.poll(() => page.evaluate(() => (window as unknown as { __gf?: { scene?: { station?: string } } }).__gf?.scene?.station)).toBe('split'); // STAGE_STATIONS: metric → split
    await page.locator('[data-testid=stage-list] button', { hasText: 'The ship' }).click();
    await expect(current(page)).toHaveText('The ship', { timeout: 5_000 });
    await expect(page.getByTestId('flagsmith-card')).toContainText('rollout_decision');
  });

  test('reduced motion: no pin, the four stages stack as plain blocks', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto('/');
    await settle(page, 800);
    const section = page.getByTestId('stages');
    await expect(section).toHaveAttribute('data-mode', 'stack');
    await expect(page.locator('.pin-spacer')).toHaveCount(0);
    const blocks = page.locator('[data-testid=stage-stack] > li');
    await expect(blocks).toHaveCount(4);
    for (let i = 0; i < 4; i++) await expect(blocks.nth(i).locator('h3')).toHaveText(STAGES[i]);
    await ctx.close();
  });

  test('phones: no pin, stacked', async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto('/');
    await settle(page, 800);
    await expect(page.getByTestId('stages')).toHaveAttribute('data-mode', 'stack');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await ctx.close();
  });
});

test.describe('What Flagsmith controls', () => {
  test('lists the six things Flagsmith decides, with the remote flags live', async ({ page }) => {
    await page.goto('/');
    const panel = page.getByTestId('flagsmith-panel');
    const rows = panel.locator('tbody tr');
    await expect(rows).toHaveCount(6);
    for (const item of ['end_screen', '4 events', 'complete API', 'demo_mode', 'site_banner', 'demo_speed'])
      await expect(panel).toContainText(item);
  });
});

// These drive the stub's dev-only overrides (src/ui/demo/_demoStub.ts). With D's real client they skip.
test.describe('remote flags (stub overrides)', () => {
  test('site_banner shows, updates live and dismisses', async ({ page }) => {
    await page.goto('/?stubBanner=Scheduled%20maintenance%20at%206%20pm');
    test.skip(!(await stubInUse(page)), 'stub client not in use');
    const banner = page.getByTestId('site-banner');
    await expect(banner).toHaveText(/Scheduled maintenance at 6 pm/);
    await page.evaluate(() => (window as unknown as { __gfStubRemote: (f: object) => void }).__gfStubRemote({ banner: 'New text' }));
    await expect(banner).toHaveText(/New text/);
    await expect(page.getByTestId('flagsmith-panel')).toContainText('New text');
    await banner.getByRole('button', { name: 'Dismiss notice' }).click();
    await expect(banner).toHaveCount(0);
  });

  test('demo_mode off hides "Run the demo" and /play?demo=1 falls back to the game', async ({ page }) => {
    await page.goto('/?stubDemo=0');
    test.skip(!(await stubInUse(page)), 'stub client not in use');
    await settle(page, 500);
    await expect(page.getByTestId('run-demo')).toHaveCount(0);
    await expect(page.getByTestId('play-run')).toBeVisible();
    await page.goto('/play?demo=1&stubDemo=0');
    await expect(page.getByTestId('start')).toBeVisible();
    await expect(page.getByTestId('demo')).toHaveCount(0);
  });
});
