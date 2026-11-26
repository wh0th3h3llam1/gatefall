// T2 Lab and Ship (06_AGENT_QA_DEMO.md). Runs against the development-only test server, where the
// "real" source is redirected to the development experiment (tests/support/env.ts).
import { expect, test, type Page } from '@playwright/test';
import { TID } from '../support/app';
import { qaEnv } from '../support/env';
import { ALLOW_SHIP, ready, waiting } from '../support/features';
import { attachGuards, settle } from '../support/guards';

test.describe.configure({ mode: 'serial' });

test.beforeEach(() => {
  test.fixme(!ready('lab', 'api'), waiting('lab', 'api'));
});

/** Normalise a variant label from the table: "Scorecard" / "control" → control; "Near miss" → near_miss. */
const variantKey = (label: string) => (/near/i.test(label) ? 'near_miss' : /score|control/i.test(label) ? 'control' : null);
const num = (s: string) => Number(s.replace(/[^0-9.\-]/g, ''));

async function openProof(page: Page, tab: 'Experiment' | 'Results' | 'Ship call') {
  await page.getByTestId(TID.proofOpen).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await sheet.getByRole('tab', { name: tab }).click();
  return sheet;
}

test('?source=sim: table numbers equal the raw JSON in the Proof drawer', async ({ page }) => {
  const guards = attachGuards(page);
  await page.goto('/lab?source=sim');
  await settle(page);
  await expect(page.getByTestId(TID.labSourceSim)).toHaveAttribute('aria-current', /page|true/);
  await expect(page.getByText(/simulated/i).first()).toBeVisible(); // label rule (§2 REQUIRED SPONSOR)

  // primary metric table: rows "<variant> | n | sum | mean"
  const rows = page.getByRole('table').first().getByRole('row');
  const fromTable: Record<string, { n: number; sum: number }> = {};
  for (const row of await rows.all()) {
    const cells = await row.getByRole('cell').allInnerTexts();
    const head = (await row.getByRole('rowheader').allInnerTexts())[0] ?? cells[0];
    const key = head ? variantKey(head) : null;
    if (!key) continue;
    const values = head === cells[0] ? cells.slice(1) : cells;
    fromTable[key] = { n: num(values[0]), sum: num(values[1]) };
  }
  expect(Object.keys(fromTable).sort()).toEqual(['control', 'near_miss']);

  const sheet = await openProof(page, 'Results');
  const raw = JSON.parse(await sheet.locator('pre').first().innerText());
  // Real Flagsmith shape (contracts §9 v1.2): results.payload.metrics[].variants.{control,near_miss}.{n,sum}
  const metrics = raw?.results?.payload?.metrics ?? raw?.payload?.metrics;
  test.skip(!metrics, 'Results not computed yet in sim (raw results null); nothing to compare.');
  const primary = metrics.find((m: { variants: Record<string, { n: number; sum: number }> }) =>
    m.variants && fromTable.control.n === m.variants.control?.n,
  );
  expect(primary, 'a metric in the raw JSON matches the table').toBeTruthy();
  for (const k of ['control', 'near_miss'] as const) {
    expect(fromTable[k].n, `${k} n`).toBe(primary.variants[k].n);
    expect(fromTable[k].sum, `${k} sum`).toBe(primary.variants[k].sum);
  }
  guards.expectClean('/lab?source=sim');
});

test('Refresh: a second click shows the countdown (RATE_LIMIT path)', async ({ page }) => {
  await page.goto('/lab?source=sim');
  await settle(page);
  const refresh = page.getByRole('button', { name: /refresh results/i });
  await refresh.click();
  await page.waitForResponse((r) => r.url().includes('/api/lab/refresh'));
  await refresh.click();
  const res = await page.waitForResponse((r) => r.url().includes('/api/lab/refresh'));
  const body = await res.json();
  expect(body.ok).toBe(false);
  expect(body.retryAfterS).toBeGreaterThan(0);
  await expect(page.getByText(/\b\d+:\d{2}\b|\b\d+\s?s\b/).first()).toBeVisible(); // countdown text
});

test.describe('operator flow (development env)', () => {
  test.beforeEach(() => {
    test.skip(!qaEnv().operatorPasscode, 'No OPERATOR_* values in .env.local to derive a test passcode.');
  });

  async function unlock(page: Page, passcode: string) {
    const field = page.getByLabel(/passcode/i);
    await field.fill(passcode);
    await field.press('Enter');
  }

  test('wrong passcode shows an error; the right one unlocks', async ({ page }) => {
    await page.goto('/lab?source=real');
    await settle(page);
    await unlock(page, 'definitely-wrong');
    await expect(page.getByRole('alert').or(page.getByText(/wrong|incorrect|not right/i)).first()).toBeVisible();
    await unlock(page, qaEnv().operatorPasscode as string);
    await expect(page.getByTestId(TID.shipOpen)).toBeEnabled();
  });

  for (const how of ['keyboard', 'click', 'drag'] as const) {
    test(`the lever opens the Ship dialog by ${how}; confirm needs "SHIP"`, async ({ page }) => {
      await page.goto('/lab?source=real');
      await settle(page);
      await unlock(page, qaEnv().operatorPasscode as string);
      const open = page.getByTestId(TID.shipOpen);
      if (how === 'keyboard') {
        await open.focus();
        await page.keyboard.press('Enter');
      } else if (how === 'click') {
        await open.click();
      } else {
        const lever = page.getByRole('slider', { name: /lever|ship/i }).or(page.locator('[data-lever]')).first();
        const box = await lever.boundingBox();
        expect(box, 'lever handle present').toBeTruthy();
        const x = box!.x + box!.width / 2;
        const y = box!.y + box!.height / 2;
        await page.mouse.move(x, y);
        await page.mouse.down();
        for (let i = 1; i <= 12; i++) await page.mouse.move(x, y + i * 20);
        await page.mouse.up();
      }
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog).toContainText(/POST .*\/experiments\/\d+\/complete\//);
      const confirm = page.getByTestId(TID.shipConfirm);
      await expect(confirm).toBeDisabled();
      await dialog.getByLabel(/type ship/i).fill('SHI');
      await expect(confirm).toBeDisabled();
      await dialog.getByLabel(/type ship/i).fill('SHIP');
      await expect(confirm).toBeEnabled();
      await page.keyboard.press('Escape'); // focus trap + Escape closes without shipping
      await expect(dialog).toBeHidden();
    });
  }

  test('ship → shipped state + Proof "Ship call" 200; a second ship gives 409', async ({ page }) => {
    test.skip(
      !ALLOW_SHIP,
      'Completes the DEVELOPMENT experiment, which other agents use. Opt in with GF_QA_ALLOW_SHIP=1 and recreate it after.',
    );
    await page.goto('/lab?source=real');
    await settle(page);
    await unlock(page, qaEnv().operatorPasscode as string);
    await page.getByTestId(TID.shipOpen).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: /near miss/i }).check();
    await dialog.getByLabel(/type ship/i).fill('SHIP');
    const shipRes = page.waitForResponse((r) => r.url().includes('/api/lab/ship'));
    await page.getByTestId(TID.shipConfirm).click();
    const res = await shipRes;
    expect(res.status()).toBe(200);
    await expect(page.getByText(/shipped: near.?miss/i)).toBeVisible();
    const sheet = await openProof(page, 'Ship call');
    await expect(sheet).toContainText(/\b200\b/);

    // Repeat ship → 409 ALREADY_COMPLETED, shown to the operator
    const again = await page.request.post('/api/lab/ship?source=real', { data: { decision: 'variant', confirm: 'SHIP' } });
    expect(again.status()).toBe(409);
    expect((await again.json()).error.code).toBe('ALREADY_COMPLETED');
  });
});
