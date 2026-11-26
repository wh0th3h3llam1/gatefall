// GATEFALL Playwright config. Owner: Agent E (06_AGENT_QA_DEMO.md "Setup").
//
// The web server is the PRODUCTION BUILD (`next build && next start`) on port 3304, built with
// development-only Flagsmith settings (see tests/support/env.ts for the guards).
//
//   npx playwright test --project=smoke        merge gate (contracts §11)
//   npx playwright test --project=api          route envelopes (C)
//   npx playwright test --project=a11y         axe on every route
//   npx playwright test --project=desktop ...  visual matrix (desktop, desktop-1280, tablet, phone,
//                                              reduced, nowebgl, lowgpu); GF_QA_ROUND=1 saves to docs/qa/round-1/
//   npx playwright test --project=motion       videos + contact sheets
import { defineConfig, devices } from '@playwright/test';
import { QA_BASE_URL, QA_PORT, qaEnv } from './tests/support/env';

const env = qaEnv();
const desktopChrome = devices['Desktop Chrome'];
const VISUAL = /visual[\\/](matrix|scene)\.spec\.ts$/;

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: 0, // a flaky pass is not a pass; investigate instead
  workers: process.env.CI ? 1 : 2,
  reporter: [['list'], ['json', { outputFile: 'test-results/results.json' }], ['html', { open: 'never' }]],

  use: {
    baseURL: QA_BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    colorScheme: 'dark',
    locale: 'en-US',
    timezoneId: 'America/Los_Angeles',
  },

  webServer: {
    command: `npm run build && npm run start -- --port ${QA_PORT}`,
    url: `${QA_BASE_URL}/`,
    // A reused server may have been started with other keys; global-setup re-checks envLabel.
    reuseExistingServer: !process.env.CI && process.env.GF_QA_FRESH !== '1',
    timeout: 600_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: env.serverEnv,
  },
  globalSetup: './tests/support/global-setup.ts',

  projects: [
    // T1 + T2: functional (smoke is the merge gate)
    {
      name: 'smoke',
      testMatch: /e2e[\\/].*\.spec\.ts$/,
      use: { ...desktopChrome, viewport: { width: 1440, height: 900 } },
    },
    // C's envelopes, plus the bundle secret scan. Browserless (request fixture).
    // State-changing routes reject a missing Origin (src/server/http.ts isSameOrigin), as browsers send one.
    { name: 'api', testMatch: /api[\\/].*\.spec\.ts$/, use: { extraHTTPHeaders: { origin: QA_BASE_URL } } },
    // T5: axe on every route
    {
      name: 'a11y',
      testMatch: /a11y[\\/].*\.spec\.ts$/,
      use: { ...desktopChrome, viewport: { width: 1440, height: 900 } },
    },

    // T3: visual matrix
    { name: 'desktop', testMatch: VISUAL, use: { ...desktopChrome, viewport: { width: 1440, height: 900 } } },
    { name: 'desktop-1280', testMatch: VISUAL, use: { ...desktopChrome, viewport: { width: 1280, height: 720 } } },
    {
      name: 'tablet',
      testMatch: VISUAL,
      use: { ...desktopChrome, viewport: { width: 768, height: 1024 }, hasTouch: true },
    },
    {
      name: 'phone',
      testMatch: VISUAL,
      use: {
        ...desktopChrome,
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'reduced',
      testMatch: VISUAL,
      use: { ...desktopChrome, viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } },
    },
    {
      name: 'nowebgl',
      testMatch: VISUAL,
      use: {
        ...desktopChrome,
        viewport: { width: 1440, height: 900 },
        launchOptions: { args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] },
      },
    },
    {
      name: 'lowgpu',
      testMatch: VISUAL,
      use: {
        ...desktopChrome,
        viewport: { width: 1440, height: 900 },
        deviceScaleFactor: 1,
        launchOptions: { args: ['--disable-gpu'] },
      },
    },

    // T3 motion proof: video on, 1440×900
    {
      name: 'motion',
      testMatch: /visual[\\/]motion\.spec\.ts$/,
      use: {
        ...desktopChrome,
        viewport: { width: 1440, height: 900 },
        video: { mode: 'on', size: { width: 1440, height: 900 } },
      },
    },
  ],
});
