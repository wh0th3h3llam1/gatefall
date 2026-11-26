# QA STATUS — GATEFALL

Owner: Agent E (`agent/e-qa`). **Last update: Thu Nov 26 09:30 PT (2026-11-26), after the M1 merge (`main` e02a63a).**
Rule: a test that was not run is **NOT TESTED**. PASS and FAIL only come with an evidence path. PARTIAL means some of the
item's clauses were tested and passed; the untested clauses are named.

App state: M1 is in. B's `/play`, C's `app/api/**` and D's real Flagsmith client are merged. `/` and `/lab` are still the
Lead's placeholders, and A's 3D scene has not landed (`/play` draws the 2D `MachineView2D`). Feature switch:
`tests/support/features.ts` → `play`, `flagsmith`, `api` = merged; `lab`, `story`, `scene` = fixme.

## 1. Acceptance items from work orders 02–05

| # | Owner | Acceptance item | Status | Evidence | Date |
|---|---|---|---|---|---|
| 02.1 | A | Machine readable/on-brand at 1440, 1280, 768; marbles move from the engine; gates flip within 1 frame | NOT TESTED | A's scene not merged (`/play` uses B's 2D view) | — |
| 02.2 | A | Story camera hopper → … → lever, no jumps; reverse; reduced motion cuts | NOT TESTED | fixme `visual/scene.spec.ts`, `visual/motion.spec.ts` | — |
| 02.3 | A | Lab towers exact counts; cams change; lever animates with ship | NOT TESTED | fixme (Lab + scene) | — |
| 02.4 | A | No bloom/glow/gradients/`transition: all`; only transform/opacity animate | NOT TESTED | round 1 review | — |
| 02.5 | A | ≤ 120 / ≤ 70 draw calls; textures ≤ 6 MB | NOT TESTED | fixme `visual/scene.spec.ts` | — |
| 02.6 | A | Poster fallback with WebGL disabled | NOT TESTED | fixme `visual/scene.spec.ts` (`nowebgl`) | — |
| 03.1 | B | 45 s run at 60 fps; F/J/←/→ and taps; pause on tab hide | **PARTIAL** | PASS: an F/J keyboard run reaches the end screen (`smoke.spec.ts` "keyboard run…", 4 runs) and real-time 10 s capture shows the timer at 0:35 (`play-running-10s.png`, 7 projects). NOT TESTED: 60 fps, ←/→, taps, pause on tab hide | 2026-11-26 |
| 03.2 | B | Exactly one `replay` event per Play Again click | **PASS** | `smoke.spec.ts` "keyboard run at ?speed=10…": `replay` count 0 before the click, 1 after, still 1 after a further 11 s flush window; "keyboard auto-repeat…": Enter held with 8 `repeat=true` keydowns → 1 `replay`. HAR `docs/proof/qa/play.redacted.har`: one events batch (202) = `$flag_exposure, run_started, run_finished, replay, run_started, run_finished` | 2026-11-26 |
| 03.3 | B | Both arms show Play Again at the same moment; only near_miss sets `sceneStore.replay` | **PASS** | `smoke.spec.ts` arm tests: `?as=demo_control` → variant `scorecard`, no `variant-caption`, `__gf.scene.replay` null; `?as=demo_near_miss` → `near_miss`, caption visible ("Late by 0.02 s at gate B" in the desktop shot), replay set. Phase `ended` → Play again visible: **0.0 ms in both arms** (rAF sampler, one-frame resolution; "visible" = `checkVisibility` with opacity) → Δ 0 ≤ 100 ms | 2026-11-26 |
| 03.4 | B | `/` sections match UI_SPEC at 1440/1280; headlines ≤ 2 lines | NOT TESTED | `/` is still the placeholder | — |
| 03.5 | B | `/lab` real JSON in Proof; "What this means" follows the template | NOT TESTED | `/lab` is still the placeholder | — |
| 03.6 | B | Accessible names, visible focus, ≥ 44 px touch targets | **PARTIAL** | PASS: axe on `/play` (idle) at 1440: 0 violations. NOT TESTED: focus visibility, touch target sizes, the end screen under axe, `/` and `/lab` (placeholders; `/` fails QA-001) | 2026-11-26 |
| 04.1 | C | Every route returns the contract envelope (zod) | **PASS** (except a successful ship) | `api/envelopes.spec.ts`: health, config, results `sim` + `real` (dev experiment 698 on the QA server), 60 s cache, refresh ×2 → `RATE_LIMIT` with `retryAfterS`; `api/operator-ship.spec.ts`: 401/403/400 ship envelopes parse with `ShipResultSchema`. A 200 ship envelope NOT TESTED (see 04.3) | 2026-11-26 |
| 04.2 | C | Admin/env keys never in client JS, responses or logs | **PARTIAL** | PASS: `api/secrets.spec.ts` (no secret value in `.next/static`, no `Api-Key` literal); every API response body in `envelopes.spec.ts` is scanned for secret values and for the unredacted env key in paths. NOT TESTED: server logs | 2026-11-26 |
| 04.3 | C | Ship end to end against simulation; repeat → 409 | NOT TESTED | **By instruction, no ship is sent to sim or real.** The completing test is fixme: it may run only when the QA server's "real" source is provably `FLAGSMITH_EXPERIMENT_ID_DEV` on the dev key **and** `GF_QA_ALLOW_SHIP=1` (`shipBlocked()` in `features.ts`). The rejected ship calls (no cookie, cross-origin, bad confirm) return before any upstream call (`app/api/lab/ship/route.ts` checks run first) | — |
| 04.4 | C | Wrong passcode ×6 → 429 | **PASS** | `api/operator-ship.spec.ts` "wrong passcode ×6": last status 429 | 2026-11-26 |
| 05.1 | D | 3 envs, warehouse Connected (JSON proof) | NOT TESTED by E | D's proof files, not re-checked | — |
| 05.2 | D | Flag, variant key, 3 metrics per env, experiments running | NOT TESTED by E (partial evidence) | `/api/config` returns `end_screen` / `scorecard` / `near_miss` / `replay` (PASS in `envelopes.spec.ts`); the demo identities are enrolled in dev experiment 698 (`exposed yes` in the debug chip; `$flag_exposure` sent) | — |
| 05.3 | D | Real sim results captured; mapper tested | NOT TESTED by E | `/api/lab/results?source=sim` parses as `LabResults` (PASS); D's unit tests not run by E | — |
| 05.4 | D | `verify-live` PASS on dev and prod | **PARTIAL** | dev: **PASS** 8/8 (§3a, `docs/proof/qa/verify-live-development.txt`). prod: NOT TESTED by E (needs `--confirm-prod`, the presenter's call) | 2026-11-26 |
| 05.5 | D | No secrets in the repo | NOT TESTED (D's pattern check) | value-match check PASS on `agent/e-qa` (`api/secrets.spec.ts`) | 2026-11-26 |

## 2. E's own acceptance (06)

| Item | Status | Notes |
|---|---|---|
| Smoke, lab and api suites green on the production build | **PARTIAL** | smoke 11/11 run tests PASS, api 15/15 run tests PASS. Lab suite fixme (page not merged); 1 completing-Ship test held back (04.3) |
| 3 QA rounds documented | NOT STARTED | starts at M2 (`GF_QA_ROUND=1`) |
| HAR + screenshots prove the real Flagsmith calls | **PARTIAL** | identify + events: `docs/proof/qa/play.redacted.har` (flags 200, identities POST 200, events 202). results + complete: not yet |
| Lighthouse and axe thresholds | axe **FAIL** on `/` (QA-001, placeholder); `/play`, `/lab` 0 violations. Lighthouse NOT TESTED | |
| 3 clean rehearsals; backup video | NOT STARTED | M5 |

## 3. Runs (real results)

**Run A, Thu Nov 26 ~09:16 PT:** `GF_QA_FRESH=1 npx playwright test` (all 11 projects), fresh `next build && next start --port 3304` of `agent/e-qa` = `main` e02a63a + E's test changes. Development env only: browser key = dev key; the "real" source → dev experiment 698; derived QA operator passcode. Chromium 158.0.8127.18, Playwright 1.65.0. Duration 3.2 min. **57 passed, 1 failed, 74 skipped (fixme), 0 flaky** (`retries: 0`).

| Project | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|
| smoke | 11 | 0 | 7 | routes clean ×3, navigation, guard self-test, plus the 6 `/play` + Flagsmith tests (above). Skipped: 7 Lab tests (page not merged) |
| api | 15 | 0 | 1 | envelopes ×6, operator/ship ×6 (cross-origin 403 on operator/refresh/ship; ship without cookie 401 `NOT_OPERATOR`; wrong passcode 401 with no cookie; right passcode 200 + `gf_op` HttpOnly SameSite=Strict; bad confirm 4xx; ×6 → 429), secrets ×3. Skipped: completing Ship (04.3) |
| a11y | 2 | **1** | 0 | `/`: `link-in-text-block` serious ×2 → QA-001 (placeholder page). `/play`, `/lab`: 0 |
| desktop, desktop-1280, tablet, phone, reduced, nowebgl, lowgpu | 4 each (28) | 0 | 9 each | route captures + **`/play` states** (idle, running at 10 s, end per arm). Story, Lab and scene captures fixme |
| motion | 1 | 0 | 3 | helper self-test (frame Δ 3.12–3.14). Story/game/ship videos fixme (need the scene) |

Every Flagsmith request in the `/play` tests carried the development key (`envKeysSeen === ['development']`). Identify was 200 in every run.

**Screens I opened and read** (scratch, `test-results/visual/`, not committed): desktop `play-running-10s` (timer 0:35, score 10, debug chip `exposed no, queued 1` = events held before exposure, as designed), desktop `play-end-control` (card, no caption, no trail), desktop `play-end-near_miss` (yellow trail through gates A and B to the wrong bin, caption "Late by 0.02 s at gate B"), phone `play-end-near_miss` (caption above the machine, card at the bottom; **QA-002**: the dev debug chip covers "Back to the story").

**Run B, verify-live:** see §3a.

### 3a. `npm run verify:live -- --env development`

**PASS**, Thu Nov 26 09:19 PT (2026-11-26T17:19:51Z), 10.4 s, 8/8 steps: admin key belongs to development (120742); warehouse connection 12731; a fresh `gf_` identity identified → near_miss; enrolled in experiment **698**; `$flag_exposure` + `run_started`, `run_finished`, `replay` flushed; demo identities `demo_control=qa_probe_dev_1→scorecard`, `demo_near_miss=qa_probe_dev_0→near_miss`; warehouse total 119 → 123 (+4 as expected); event names listed. Console output: `docs/proof/qa/verify-live-development.txt`. (The script also rewrites D's `docs/proof/flagsmith/verify-live-development.json`; E restored D's copy and did not commit it.)

## 4. Defects (UI_SPEC §11)

| ID | Screen | Severity | Owner | Status |
|---|---|---|---|---|
| QA-001 | `/` placeholder: inline links distinguished by colour only (axe serious) | serious | B (when `app/page.tsx` is built) | open |
| QA-002 | `/play` end screen at 390: dev-only debug chip covers "Back to the story" | low (dev only) | B | open |

## 5. How the harness works

- **Server:** `playwright.config.ts` builds and starts the production build on **:3304**. Env comes from `.env.test.local` or `.env.local` via `tests/support/env.ts`, which forces `NEXT_PUBLIC_GF_ENV_LABEL=development`, sets the browser key to `FLAGSMITH_ENV_KEY_DEV` and **points the "real" source at the development experiment** (`FLAGSMITH_EXPERIMENT_ID_DEV`, now 698). It refuses to start if the browser key equals the production key. The operator passcode and cookie secret are **derived test values** (from the operator values, else the admin key; never printed, never the presenter's). This worktree's `.env.local` has empty `OPERATOR_*`, so without this the operator routes would be disabled.
- **Guards:** every Flagsmith request must carry the development key. `global-setup.ts` checks `/api/health` → `envLabel: development` before any test (live now that C merged). `GF_QA_FRESH=1` forces a fresh build.
- **API requests** send `Origin: http://localhost:3304` (the routes reject a missing Origin, like a browser POST would carry).
- **Refresh tests** use `source=real` (= dev on the QA server), so tests never spend the sim experiment's 5-minute refresh budget used in rehearsals.
- **Ship:** `shipBlocked()` keeps every completing Ship test fixme unless the target is provably the dev experiment AND `GF_QA_ALLOW_SHIP=1`. Nothing is ever shipped to sim or production by tests.
- **Screens:** `GF_QA_ROUND=N` writes shots, axe JSON and motion sheets to `docs/qa/round-N/`; otherwise `test-results/visual/` (gitignored). Videos → `node tests/visual/contact-sheet.mjs --all <dir>`.

```powershell
$env:GF_QA_FRESH='1'; npx playwright test --project=smoke --project=api
```

## 6. Notes

- `window.__gf.scene.replay` (E's contract change request) is implemented by B in `src/ui/Providers.tsx`; used by the arm tests.
- Events are held until exposure by design (`src/flagsmith/client.ts`): run 1's `run_started`/`run_finished` go out right after `$flag_exposure` at the first end screen. The replay assertions count the events payloads, so they include this.
- Lead (package.json): `@axe-core/playwright` resolves `playwright-core` 1.65.1 vs 1.65.0; `axe.spec.ts` casts the page type. An npm override would remove the cast.
- Next 16 `cacheComponents` keeps the previous route mounted but hidden (React `<Activity>`); selectors filter to visible elements.
