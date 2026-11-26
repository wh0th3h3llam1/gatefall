# QA STATUS — GATEFALL

Owner: Agent E (`agent/e-qa`). **Last update: Thu Nov 26 06:15 PT (2026-11-26).**
Rule: a test that was not run is **NOT TESTED**. PASS and FAIL only come with an evidence path.

App state at this update: the **scaffold** (placeholder `/`, `/play`, `/lab`; no `app/api/**`, no scene, no Flagsmith client). No feature from A, B, C or D has merged into this branch, so **every acceptance item below is NOT TESTED**. The specs that will test them are written and marked `test.fixme` (reported as skipped, never as passed) until their feature merges.

## 1. Acceptance items from work orders 02–05

| # | Owner | Acceptance item | Status | Spec that will test it | Evidence | Date |
|---|---|---|---|---|---|---|
| 02.1 | A | Machine readable and on-brand at 1440, 1280, 768; marbles move from the engine; gates flip within 1 frame of input | NOT TESTED | `visual/matrix.spec.ts` (screens, read by E) · `visual/motion.spec.ts` "game run" | — | — |
| 02.2 | A | Story camera hopper → gate → split → towers → lever, no jumps; reverse scroll works; reduced motion cuts cleanly | NOT TESTED | `visual/scene.spec.ts` "story scroll…" + "reduced motion" · `visual/motion.spec.ts` "story scroll" | — | — |
| 02.3 | A | Lab towers show exact store counts; cams change with data; lever animates with ship state | NOT TESTED | `visual/matrix.spec.ts` /lab states · `visual/motion.spec.ts` "ship" (opt-in) | — | — |
| 02.4 | A | No bloom/glow/gradients/`transition: all`; only transform and opacity animate in the DOM | NOT TESTED | manual review + taste-skill `lint.mjs` (round 1) | — | — |
| 02.5 | A | ≤ 120 draw calls high, ≤ 70 low; textures ≤ 6 MB GPU | NOT TESTED | `visual/scene.spec.ts` "draw calls" (texture memory: manual, DevTools) | — | — |
| 02.6 | A | Poster fallback with WebGL disabled | NOT TESTED | `visual/scene.spec.ts` "stage present…" in project `nowebgl` | — | — |
| 03.1 | B | Full 45 s run at 60 fps; F/J/←/→ and taps work; pause on tab hide | NOT TESTED | `e2e/smoke.spec.ts` "keyboard run" (keys) · T4 trace (fps) · tab-hide: to add when B lands | — | — |
| 03.2 | B | Exactly one `replay` event per Play Again click | NOT TESTED | `e2e/smoke.spec.ts` "keyboard run…exactly one replay" + "auto-repeat…" | — | — |
| 03.3 | B | Both arms show Play Again at the same moment; only near_miss sets `sceneStore.replay` | NOT TESTED | `e2e/smoke.spec.ts` "arm scorecard/near_miss" + "±100 ms" | — | — |
| 03.4 | B | `/` sections match UI_SPEC placement at 1440/1280; headlines ≤ 2 lines at 1440, 768, 390 | NOT TESTED | `visual/matrix.spec.ts` "/ story sections" (line count is a soft assert; placement is read by E) | — | — |
| 03.5 | B | `/lab` shows real JSON in Proof; "What this means" follows the template rules | NOT TESTED | `e2e/lab.spec.ts` "table numbers equal the raw JSON" (template sentence: to add once B's copy lands) | — | — |
| 03.6 | B | Accessible names, visible focus, ≥ 44 px touch targets | NOT TESTED | `a11y/axe.spec.ts` + keyboard pass (T5) + `phone` screens | — | — |
| 04.1 | C | Every route returns the contract envelope (zod-validated) | NOT TESTED | `api/envelopes.spec.ts` (parses with `src/contracts/api.ts` schemas) | — | — |
| 04.2 | C | Admin key and env keys never in client JS, responses or logs | NOT TESTED | `api/secrets.spec.ts` (bundle) · `api/*.spec.ts` (every response body) · logs: manual | Harness check runs and passes on the scaffold bundle, which has no keys yet: not evidence for C's routes | — |
| 04.3 | C | Ship works end to end against **simulation**; repeat ship → 409 | NOT TESTED | `api/operator-ship.spec.ts` and `e2e/lab.spec.ts`, opt-in `GF_QA_ALLOW_SHIP=1`. **Gap:** the QA server ships the *development* experiment (see §4); the sim ship is a Lead/D rehearsal | — | — |
| 04.4 | C | Wrong passcode ×6 → 429 | NOT TESTED | `api/operator-ship.spec.ts` "wrong passcode ×6" | — | — |
| 05.1 | D | 3 envs, warehouse Connected in all 3 (JSON proof) | NOT TESTED by E | D's proof: `docs/proof/flagsmith/api/wh*.redacted.json` (not re-checked by E) | — | — |
| 05.2 | D | Flag `end_screen` + key `near_miss`; 3 metrics per env; experiments running dev/sim/prod | NOT TESTED by E | D's proof in `docs/proof/flagsmith/` · `api/envelopes.spec.ts` checks the flag names via `/api/config` | — | — |
| 05.3 | D | Real sim results JSON captured; mapper tested against it | NOT TESTED by E | `node --test src/flagsmith/__tests__` (D) · `api/envelopes.spec.ts` results envelope | — | — |
| 05.4 | D | `verify-live` PASS on dev and prod | NOT TESTED | `npm run verify:live -- --env development` at each merge point (script not written yet) | — | — |
| 05.5 | D | No secrets in the repo | NOT TESTED (D's pattern check) | `api/secrets.spec.ts` "no secret value is in any tracked file" checks exact values | Harness check passes on `agent/e-qa` as of 06:10 PT (value match, names only). D's `git grep` pattern check not run by E | — |

## 2. E's own acceptance (06)

| Item | Status | Notes |
|---|---|---|
| Smoke, lab and api suites green on the production build | NOT TESTED (features not merged) | Harness green on the scaffold, see §3 |
| 3 QA rounds documented with screenshots and top-3 fixes verified | NOT STARTED | starts at M2 merge; `GF_QA_ROUND=1` writes to `docs/qa/round-1/` |
| HAR + screenshots prove the real Flagsmith calls | NOT TESTED | HAR test written (`smoke.spec.ts` → `docs/proof/qa/play.redacted.har`) |
| Lighthouse and axe thresholds met | axe: **FAIL on the scaffold `/`** (QA-001); Lighthouse NOT TESTED | |
| 3 clean rehearsals; backup video | NOT STARTED | M5 |

## 3. Harness runs (real results)

Run: Thu Nov 26 ~06:10 PT, `GF_QA_FRESH=1 npx playwright test` over all 11 projects, on a fresh `next build && next start --port 3304` of this branch (the scaffold), with development-only env. Chromium 158.0.8127.18 (Playwright 1.65.0).

| Project | Passed | Failed | fixme/skipped | Notes |
|---|---|---|---|---|
| smoke | 5 | 0 | 13 | `/`, `/play`, `/lab`: 0 console errors, 0 failed requests; client navigation clean; guard self-test proves a console error, a 404 and a refused request are all caught |
| api | 3 | 0 | 12 | secrets scan: `.next/static` has no secret value and no `Api-Key` literal; no secret value in any tracked file |
| a11y | 2 | **1** | 0 | `/`: axe `link-in-text-block` (serious) ×2 on the scaffold's inline `/play` and `/lab` links → QA-001. `/play`, `/lab`: 0 violations |
| desktop, desktop-1280, tablet, phone, reduced, nowebgl, lowgpu | 3 each (21) | 0 | 10 each | full-page + viewport shots of 3 routes; no horizontal overflow at any width. Shots were scratch (`test-results/visual/`), not committed: scaffold pages only |
| motion | 1 | 0 | 3 | helper self-test: 6 frames of a moving box, frame Δ 3.12–3.14 (threshold 0.5), static page Δ < 0.05; contact sheet written. `contact-sheet.mjs` on the recorded video made a correct 3×2 ffmpeg sheet (frames at 0.38–4.22 s) |

Screens I opened and read: `phone/home-full.png`, `desktop/lab-viewport.png`, the two self-test contact sheets. They show the scaffold as written; there is no product UI to critique yet.

## 4. How the harness works

- **Server:** `playwright.config.ts` builds and starts the production build on **:3304**. Env comes from `.env.test.local` or `.env.local` via `tests/support/env.ts`, which forces `NEXT_PUBLIC_GF_ENV_LABEL=development`, sets the browser key to `FLAGSMITH_ENV_KEY_DEV`, and **redirects the "real" source to the development experiment** (`FLAGSMITH_ENV_KEY_REAL`/`EXPERIMENT_ID_REAL` ← dev values). The server cannot read, refresh or complete production. It refuses to start if the browser key equals the production key. The operator passcode and cookie secret are **derived test values**, not the presenter's.
- **Guards:** every Flagsmith request in the play tests must carry the development key (`envKeysSeen === ['development']`). `global-setup.ts` refuses a reused server whose `/api/health` reports another envLabel. Use `GF_QA_FRESH=1` to force a fresh build.
- **Feature switch:** `tests/support/features.ts` holds `MERGED.{play,flagsmith,api,lab,story,scene}`. Flip one line when a feature merges, or try it early with `GF_READY=play,flagsmith`.
- **Opt-in destructive:** `GF_QA_ALLOW_SHIP=1` enables tests that complete the development experiment (other agents use it; recreate it after).
- **Screens:** `GF_QA_ROUND=N` writes the matrix, axe JSON and motion sheets to `docs/qa/round-N/`; without it they go to `test-results/visual/` (gitignored).
- **Contact sheets from videos:** `node tests/visual/contact-sheet.mjs --all test-results --out docs/qa/round-N/motion` (needs ffmpeg on PATH or `FFMPEG`/`FFPROBE`).

```powershell
$env:GF_QA_FRESH='1'; npx playwright test --project=smoke
```

## 5. Open requests and notes

- **Contract change request (B):** expose `window.__gf.scene.replay` (or the near-miss flag) in development so E can assert "only near_miss sets `sceneStore.replay`". The contract `__gf.scene` has only `{station, quality, drawCalls}`. The arm test fails loudly if the hook is missing.
- **Lead (package.json):** `@axe-core/playwright` 4.14.0 resolves `playwright-core` 1.65.1 while `@playwright/test` uses 1.65.0. Runtime is fine; the types clash, so `axe.spec.ts` casts the page. An `overrides: { "playwright-core": "1.65.0" }` would remove the cast.
- **Next 16 note for all specs:** with `cacheComponents`, the previous route stays mounted but hidden (React `<Activity>`), so selectors must filter to visible elements (`.filter({ visible: true })`). This caught the first smoke run.
- `tsc --noEmit` reports `app/layout.tsx: Cannot find name 'LayoutProps'` until `next build` has generated `.next/types` (it typechecks clean after a build). Not a test file.
