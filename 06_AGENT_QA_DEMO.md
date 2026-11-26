# 06 — Agent E: Visual and Functional QA, Performance, Demo Rehearsal

## Mission
Prove that everything works on the **running app**, with screenshots and network evidence, not DOM snapshots alone. Run three critique-and-fix rounds against the design skills. Rehearse the 2-minute demo until it runs clean 3 times in a row. Report PASS, FAIL or NOT TESTED with evidence for every item.

## Read First
`00_MASTER_PLAN.md` §2, §8 · `01_SHARED_CONTRACTS.md` §9–§10 · `UI_SPEC.md` (all) · `03_AGENT_FRONTEND.md` Handoff (testids) · skills: taste-skill `references/critique.md`, Emil `review-animations` + `animation-performance`, vercel web-interface-guidelines `command.md`, impeccable `critique`/`audit`, juliobsz `/jury` (optional, from `skills_plugins/juliobsz_skills-main.zip`).

## Dependencies
A running app (`npm run build && npm run start` for gates; dev only for quick looks). Dev-env Flagsmith keys. D's `verify-live.ts`.

## Owned Files
`tests/**`, `playwright.config.ts`, `docs/qa/**`, `docs/proof/qa/**`, the "QA issues log" in UI_SPEC.md §11 (append only)

## Do Not Touch
All app source. File defects instead, in UI_SPEC §11 plus the owner's PROGRESS row.

## Setup
- Playwright MCP: `claude mcp add playwright -- npx @playwright/mcp@<pin: newest version ≥14 days old; check with npm view @playwright/mcp time>`. The CLI fallback is `npx playwright test`. The desktop app's built-in browser pane also works for quick visual checks.
- `npx playwright install chromium`.
- `playwright.config.ts` projects:
  - `smoke` (chromium 1440×900)
  - `desktop` (1440×900, 1280×720)
  - `tablet` (768×1024)
  - `phone` (390×844, hasTouch)
  - `reduced` (1440×900, `reducedMotion:'reduce'`)
  - `nowebgl` (`--disable-webgl --disable-3d-apis`)
  - `lowgpu` (`--disable-gpu`, DPR 1)

  `webServer: { command: 'npm run start', port: 3000, reuseExistingServer: true }`, and env from `.env.test` (development keys only).

## Tasks
**[DEMO CRITICAL] T1 — Smoke suite (by M1)** `tests/e2e/smoke.spec.ts`
- `/`, `/play` and `/lab` load with **zero console errors** and no failed requests (`page.on('console')`, `page.on('requestfailed')`).
- `/play` keyboard run: Start → 3·2·1 → press F and J alternately for 45 s (use `page.clock` to fast-forward if B exposes a `?speed=10` dev flag; otherwise run in real time once) → the end screen appears → Play again.
- **Network assertions (sponsor proof):** an identify request to Flagsmith's edge API returns 200; an events POST carrying `replay` is sent **exactly once** after one Play-again click (intercept with `page.route` passthrough and count; capture a HAR to `docs/proof/qa/play.har` with keys redacted).
- Both arms: run once as `?as=demo_control` (no `variant-caption`, `sceneStore.replay` null) and once as `?as=demo_near_miss` (caption visible, replay plays). Assert that Play Again becomes visible at the same time in both (±100 ms).

**[DEMO CRITICAL] T2 — Lab and Ship (by M3)** `tests/e2e/lab.spec.ts`
- `?source=sim` shows numbers that equal the raw JSON in the Proof drawer (parse the `<pre>` and compare with the table cells).
- Refresh: a second click shows the countdown (RATE_LIMIT path).
- Operator flow in the **development** env: wrong passcode shows an error; right passcode unlocks; the lever opens the dialog by keyboard (Enter on "Ship the winner…"), by click and by drag (`mouse.down/move/up`); confirm stays disabled until "SHIP" is typed; ship → shipped state + Proof "Ship call" shows the 200 response. A second ship gives 409 and the message.
- `tests/api/*.spec.ts`: the contract envelopes (see 04 Tests).

**[DEMO CRITICAL] T3 — Visual QA (every merge point from M2)** `tests/visual/*.spec.ts` plus manual review
- Screenshot every section of `/` at 1440, 1280, 768 and 390, plus `/play` (idle, running at 10 s, end screen per arm), plus `/lab` (empty, computed, shipped, error by blocking the API with `page.route`), plus reduced, nowebgl and lowgpu. Save to `docs/qa/round-N/`.
- **3D motion proof:** record videos (`video: 'on'`) of the story scroll (0→100% over 12 s with `mouse.wheel`), a game run, and the ship. Extract 6 frames per video into a contact sheet (`ffmpeg` if available, or Playwright screenshots at intervals). Check that the camera actually moved between stations (compare frames), marbles move, and the gates flip.
- **Look at every screenshot** (Read tool) and critique with taste-skill `critique.md` (the 14 passes and score), Emil's review table format (Before | After | Why), the vercel guidelines output format, and impeccable `critique`. Write `docs/qa/round-N/REPORT.md`: scores, the **top 3 defects** (owner, file, fix), and PASS/FAIL per acceptance item. The Lead assigns the fixes; you re-screenshot and retest.
- Run `node <taste-skill>/scripts/inspect.mjs http://localhost:3000/` on the production build and fix-list every FAIL (the 3D canvas page may WARN on the "pictures floor"; defend it with UI_SPEC §9.3 or fix it).
- Run `node <taste-skill>/scripts/lint.mjs src app` for banned patterns.

**[DEMO CRITICAL] T4 — Performance (M3, M4)**
- Chrome trace (`page.tracing` or the DevTools Performance panel in the browser pane) for a 10 s story scroll and a 10 s run at 1440×900 high tier: report FPS, long tasks over 50 ms, and draw calls (`window.__gf.scene.drawCalls`). Budget: ≥ 55 fps average, no long task over 100 ms during the run. JS for `/play` ≤ 450 KB gzip.
- Lighthouse on `/` (desktop): Performance ≥ 70 (3D page), Accessibility ≥ 95, Best Practices ≥ 95.

**[DEMO CRITICAL] T5 — Accessibility and behaviour**
- Keyboard-only: tab order on `/` (skip link first), `/play` (Start, gates, Play again), `/lab` (tabs, refresh, proof, operator, lever button, dialog trap + Escape).
- axe scan (`@axe-core/playwright`, request the dependency from the Lead) on all routes: 0 serious or critical.
- Contrast spot-checks: yellow chapter text, field text, muted text.
- Reduced motion: no camera flight, no Lenis, the replay shows stills, content is complete.

**[DEMO CRITICAL] T6 — Rehearsal and recording (M5, M6)**
- Run the 00 §8 script three times in a row with zero mistakes; time each segment.
- Recording settings: 1440×900 browser window, 60 fps, system cursor, notifications off, a clean browser profile, the dev env for the variant segments, and the prod (or sim, labelled) Lab.
- Backup recording at M5 with Simulation data. Save the raw clips list in `docs/qa/recording.md`.
- Pre-flight checklist before the final recording: prod results refreshed less than 5 min ago; the Flagsmith dashboard tab open on the experiment; the operator passcode at hand; `npm run reset:sim` done; the browser zoom at 100%; the console clean.

## Contracts
Uses the testids from 03 Handoff, the API envelopes from 01 §9, `window.__gf` dev hooks (A and B).

## Tests
This agent *is* the tests. Never invent results: a test you did not run is **NOT TESTED**.

## Acceptance
- [ ] Smoke, lab and api suites green on the production build.
- [ ] 3 QA rounds documented with screenshots and top-3 fixes verified.
- [ ] HAR plus screenshots prove the real Flagsmith calls (identify, events, results, complete).
- [ ] Lighthouse and axe thresholds met, or the gaps logged with reasons.
- [ ] 3 clean rehearsals; backup video recorded.

## Handoff
`docs/qa/STATUS.md`: a table of every acceptance item from 02–05 with PASS/FAIL/NOT TESTED, the evidence path, and the date. Update PROGRESS.md.

## Paste-Ready Prompt
```
You are Agent E (QA + demo) for GATEFALL, worktree branch agent/e-qa. Read 00_MASTER_PLAN.md §2 §8,
01_SHARED_CONTRACTS.md §9-§10, UI_SPEC.md and 06_AGENT_QA_DEMO.md. Load taste-skill critique.md,
Emil review-animations + animation-performance, vercel web-interface-guidelines command.md and
impeccable critique before reviewing. Edit ONLY tests/**, playwright.config.ts, docs/qa/**,
docs/proof/qa/** and append to UI_SPEC.md §11. Use Playwright MCP (or the CLI) against the RUNNING
production build with development Flagsmith keys only. Write T1 smoke first. For visual QA you must
open and look at every screenshot, record motion videos and contact sheets; DOM snapshots alone are not
visual QA. Report PASS/FAIL/NOT TESTED with evidence paths, the top 3 defects per round with owner and
file, and never claim a test you did not run. Update docs/qa/STATUS.md and PROGRESS.md and commit with
the repo attribution lines.
```
