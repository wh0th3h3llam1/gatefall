// Console-error and failed-request guards. Owner: Agent E.
import { expect, type Page, type Request, type Response } from '@playwright/test';

export interface GuardIssue {
  kind: 'console' | 'pageerror' | 'requestfailed' | 'http';
  text: string;
  url?: string;
}

export interface Guards {
  issues: GuardIssue[];
  /** Assert nothing was recorded. Prints every issue on failure. */
  expectClean(label?: string): void;
}

export interface GuardOptions {
  /** Ignore requests matching these (e.g. a route the test aborts on purpose). */
  ignoreUrls?: RegExp[];
  /** Ignore console text matching these. Keep empty unless a reason is written next to it. */
  ignoreConsole?: RegExp[];
}

/**
 * Records console errors, uncaught page errors, failed requests and HTTP >= 400 responses.
 * Attach BEFORE page.goto.
 */
export function attachGuards(page: Page, opts: GuardOptions = {}): Guards {
  const issues: GuardIssue[] = [];
  const ignoredUrl = (url: string) => (opts.ignoreUrls ?? []).some((r) => r.test(url));

  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if ((opts.ignoreConsole ?? []).some((r) => r.test(text))) return;
    // Chrome logs a console error for every failed resource; those are reported as `http` below.
    if (/^Failed to load resource: the server responded with a status of/.test(text)) {
      const url = msg.location().url;
      if (url && ignoredUrl(url)) return;
    }
    issues.push({ kind: 'console', text, url: msg.location().url });
  });
  page.on('pageerror', (err) => issues.push({ kind: 'pageerror', text: `${err.name}: ${err.message}` }));
  page.on('requestfailed', (req: Request) => {
    if (ignoredUrl(req.url())) return;
    issues.push({ kind: 'requestfailed', text: req.failure()?.errorText ?? 'failed', url: req.url() });
  });
  page.on('response', (res: Response) => {
    if (res.status() < 400 || ignoredUrl(res.url())) return;
    issues.push({ kind: 'http', text: `${res.status()} ${res.request().method()}`, url: res.url() });
  });

  return {
    issues,
    expectClean(label = 'page') {
      const lines = issues.map((i) => `[${i.kind}] ${i.text}${i.url ? ` (${i.url})` : ''}`);
      expect(lines, `${label}: console errors / failed requests`).toEqual([]);
    },
  };
}

/** Wait until the network has been quiet, without failing on long-lived connections. */
export async function settle(page: Page, ms = 500): Promise<void> {
  await page.waitForLoadState('load');
  await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => {});
  await page.waitForTimeout(ms);
}
