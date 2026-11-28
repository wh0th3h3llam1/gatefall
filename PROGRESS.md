# PROGRESS

**Deadline:** Sun Nov 29, 06:30 PT (20:00 IST). **Submit target:** 05:00 PT.
**Last update:** Wed Nov 25, 21:50 PT (T+3.3h), by the Lead.

## RESUME HERE
1. ✅ Flagsmith is set up by the Lead (Wed 21:50–22:05 PT). Log: `docs/proof/flagsmith/setup-log.md`. `.env.local` is filled in `gatefall/`, `gatefall-wt/d-flagsmith/` and `gatefall-wt/c-api/`. Copy it to the other worktrees when you start them.
2. **Agent D** (`gatefall-wt/d-flagsmith`): T1–T3 and the dev/sim half of T5 are **done**. Start at T4 (the SDK wrappers). `mapResults.ts` must target the real shape in contracts §9 v1.2 and `tests/fixtures/*.sim.json`. Then T7 (`simulate.ts`, formalising the Lead's scratch seeding) and T8. **Prod experiment 545 is a draft: start it at the Vercel prod deploy.**
3. Agents A, B, C (worktrees `a-3d`, `b-front`, `c-api`): run `npm ci`, then paste the prompt at the end of each agent file. E starts at M1.
4. ✅ Public repo: https://github.com/wh0th3h3llam1/gatefall (`main` pushed Wed ~22:00 PT). Agents push their own `agent/*` branches; the Lead merges into `main` at merge points.

## Milestones
| Milestone | Target (PT) | State |
|---|---|---|
| Plan docs | Wed 21:00 | ✅ done |
| M0 Foundations | Wed 23:30 | 🟡 scaffold done and pushed to GitHub (public); Flagsmith setup pending |
| M1 Playable + experiment started | Thu 10:00 | 🟡 main merged Thu 09:20 PT (D, C, B, E; A still working). Real Flagsmith client and admin wired in. Verified in the browser at 1440: a `/play` run as `demo_near_miss` (exposed=true, near-miss caption, calls to edge `flags/`, `identities/` and `events.api.flagsmith.com/v1/events`). Dev 698 results show the near_miss arm enrolled. Prod 545 is still a draft: it needs the Vercel prod deploy (Vercel account: user). |
| Deploy + traffic wave 1 | Thu 12:00 | ⏳ |
| M2 Story + Lab | Thu 22:00 | ⏳ |
| M3 Ship | Fri 16:00 | ⏳ |
| M4 Freeze | Sat 14:00 | ⏳ |
| M5 Rehearsal + backup video | Sat 20:00 | ⏳ |
| M6 Final data + real ship | Sun 02:00–03:00 | ⏳ |
| Submit | Sun 05:00 | ⏳ |

## Per-agent state
| Agent | Branch | State | Last verified | Notes |
|---|---|---|---|---|
| Lead | main | scaffold committed | Wed 21:45: `next build`, `tsc`, `eslint` clean; `/`, `/play`, `/lab` render in the browser with 0 console errors | worktrees in `D:/Code/Hackathons/gatefall-wt/*` (no node_modules yet) |
| A 3D/UI | agent/a-3d | T1–T5 + T7 done; both open items closed; ready for M1 merge | Thu 14:40 PT: `tsc`, `eslint src/scene src/motion`, `next build` clean; `npm test` runs 0 tests on this branch. **Draw calls:** the towers view peaks at 107 with the lids down (was ~125); budget ≤120. Static Lab parts are merged into one mesh per material, and the two towers share one plinth, glass, marble and lid mesh. Low tier max 48. **10 s traces** (DevTools protocol, production build, Edge headless on a real Intel UHD GPU, 1440×900 @1.25, high tier pinned, 3 runs each): play (harness; `/play` is still a placeholder here): 0 long tasks, frame p95 6.2 ms (uncapped ~165 fps), 45–49 draw calls; story scroll (real wheel, all 5 stations and back): 0 long tasks, main thread ≤38 % busy, p95 18 ms overall, towers/lever GPU-bound at 12–18 ms, 43–102 draw calls. Traces and numbers in `docs/proof/perf/` (README). **Fixed while tracing:** Lenis never ran (its instance arrived after my effect), so wheel scrolling on the story page did nothing; story progress stuck at 0.25 after a jump straight to the bottom; Lab lids hovered off-frame if the Lab mounted already shipped | Exports: `Stage`, `StageOrPoster`, `ForkMark`, `SmoothScroll`, `useScrollStory`, `useReducedMotion`, `reveal`, `rollFigures`; CSS `src/styles/{tokens,theme,motif,motion}.css`; `public/{poster.webp,og.png,favicon.svg}`. `?perf` turns on the read-only `window.__gf.scene` draw-call readout in production builds. **Simulated:** `src/scene/_stubs.ts` (stub engine/layout/stores; delete at merge, the only seam is `src/scene/deps.ts`); Lab QA data = sim fixture + invented `large` preset; the traces use the stub engine. Labels for B: `lab-tower-label`, `__name`, `__k`, `data-variant`, `data-shipped`. Open: OG crop shows the disc's left edge cut straight; re-trace the real `/play` and `/` after M1 |
| B Frontend | agent/b-front | **M7 done (story redesign + demo mode).** "/" rebuilt dark-only on tokens (no data-ink flips): hero with the Lead's H1/subtext, "Run the demo" + "Play a run"; nav gatefall · How it works · Live results · Lab · Play a run on one line; `site_banner` bar (live via subscribeRemoteFlags, dismissible); WhyItMatters row; How it works pinned (local stand-in `src/ui/story/pinStages.ts` with A's exact API, `pinStages(el, count, onStage, opts)` + `stageScrollY`; swap the import to `@/motion/pinStages` when A's M7 merges), stations from the Lead-approved `STAGE_STATIONS` (gate, split, towers, lever) added to `src/contracts/stations.ts`, 4 clickable steps with ticks + progress bar, plain explanation, "In Flagsmith" card from /api/config; reduced motion and <768 px stack; TheTest (two end screens side by side), Live results, new FlagsmithPanel, MachineRoom grey/orange copy, CTA, Footer rethemed. `/play?demo=1`: seeded engine bot (`start({ bot })`, own PRNG, re-simulates exactly), top bar with steps, Pause, Skip, "Development environment, simulated players"; calls drawer (bottom sheet on phones); results card. Main client is never identified, exposed or tracked in demo mode. | Fri PT, `main` a7356e4 merged in. `npm test` 51 pass, `tsc`, `eslint` (0 errors), `next build` clean. New specs `tests/e2e/story-m7.spec.ts` + `tests/e2e/demo.spec.ts`: 10/10 pass against the dev server (Chromium + SwiftShader). Checked 1440 and 390: hero 2 lines, no h-scroll, 0 console errors; pin walks flag → metric → split → ship, camera hopper → gate → split → lever; demo completes in ~33 s with 8 calls in order; only Flagsmith request from the main client in demo mode is `GET /api/v1/flags/`. Screenshots `docs/qa/b/m7-*` | **STUBBED (labelled in UI as "stub client"):** `src/ui/demo/_demoStub.ts` implements D's `remote.ts` + `demoClient.ts` contract; every import goes through `src/ui/demo/demoApi.ts` (swap two lines at merge, delete the stub). Stub SDK calls are timed no-ops that send nothing; `results()` is real (`/api/lab/results?source=sim`). Remote flags are local defaults (demoMode on, banner none, speed 2); dev-only overrides `?stubDemo=0`, `?stubBanner=`, `?stubSpeed=`, `?stubArm=`, `window.__gfStubRemote()`. **Waiting on A:** dark tokens (B uses `--ground/--surface/--field-ink/--ink/--on-field/--muted/--accent/--accent-ink`, `--control` with a `--muted` fallback); until they land the page renders on the old light palette and accent text on light is low contrast. Hero hopper still sits behind the end of the H1 at 1440×900 (camera framing). **Open (B):** marble progress rail (§2.1); T6 polish. Selectors added: `hero-title`, `hero-sub`, `run-demo`, `play-run`, `stages`, `stage-list`, `stage-text`, `stage-stack`, `flagsmith-card`, `flagsmith-panel`, `site-banner`, `demo`, `demo-step`, `demo-pause`, `demo-skip`, `demo-tag`, `demo-drawer`, `demo-call`, `demo-results`, `demo-run-again`. |
| C Backend | agent/c-api | T1–T4 done (T5 not started) | Wed 22:10 PT: every route curl-verified on dev :3302 (see `docs/proof/api/README.md`). `tsc`, `eslint` and `next build` are clean. `grep -r "Api-Key" .next/static` is empty, and no env/admin key value appears in `.next/static` or the proof files | **⚠ Ship was tested on DEVELOPMENT experiment 543, which is now COMPLETED (rollout variant 37020). Recreate and start a dev experiment if /play dev testing needs one.** Sim 544 and prod 545 were not touched (only a results refresh on sim). Results use the fetch Data Cache (60 s, tag `results-<source>`, only 200s are stored). Refresh and Ship call `revalidateTag(tag,{expire:0})`. Flagsmith admin calls go through `src/server/_flagsmithStub.ts` (real fetches, no mock data) until D's `admin.ts`/`mapResults.ts` merge. The swap point is `src/server/flagsmith.ts`, and the signatures are in the side-session note `c-api-signatures-for-D.md`. The operator rate limit is in-memory, per instance, and resets on a cold start. `/api/config` is prerendered at build, so `operatorEnabled` and `sources` follow the build-time env. |
| D Flagsmith | agent/d-flagsmith | T4, T7 done; T8 index started | Thu 06:30 UTC: `npm test` 24/24, `tsc` clean (after `npx next typegen`), eslint clean; `verify:live --env simulation` PASS; `npm run sim --players 40 --seed 8` sent 153 events | SDK 12.4.0 names checked against types.d.ts. `preventFetch` throws without defaultFlags, so not used. Node strip-types needs `.ts` specifiers: scripts/tests register `scripts/ts-hooks.mjs` and import dynamically (alternative: Lead adds `allowImportingTsExtensions`). admin.ts/mapResults.ts match C's note (`mapResults(exp, raw)`). Pre-exposure run events are held and sent after the exposure. |
| E QA/Demo | agent/e-qa | M1 merged in; `/play` + API suites live (Lab, story, scene still fixme) | Thu 09:16 PT, fresh prod build of main e02a63a on :3304, dev env only: **57 passed / 1 failed / 74 fixme**. smoke 11/11 ✅ (one `replay` per Play again, auto-repeat safe, both arms, Play again Δ 0 ms, identify 200, HAR), api 15/15 ✅, visual 28/28 ✅, a11y 2/3 (❌ QA-001 on placeholder `/`). `verify:live --env development` PASS 8/8 (exp 698) | `docs/qa/STATUS.md`: 03.2, 03.3, 04.4 PASS; 04.1 PASS bar the ship-200 path; 03.1, 03.6, 04.2, 05.4 PARTIAL. Completing Ship is NOT TESTED by instruction (never sim/real; dev only with `GF_QA_ALLOW_SHIP=1`). QA-002 (dev chip covers end-card link at 390) for B. Lead: pin `playwright-core` 1.65.0 (axe type clash). Note: this worktree's `.env.local` has empty `OPERATOR_*` (operator disabled on a plain build) |
| F Skill | agent/f-skill | **Track 04 skill done:** `skills/flagsmith-experiment-rollout/` (SKILL.md, `scripts/xp.sh`, `scripts/results.jq`, `references/`); README §Track 04; proof `docs/proof/skill/` | Fri Nov 27 20:49–20:58 UTC, dev env 120742 only: 3 fresh agents ran it end to end. Exp **1504** on throwaway `skill_demo_cta` (307773) → SHIP_VARIANT (124/116, 0.234→0.414, ctw 0.986) → completed `variant` → `eval --test` try_free ×5 → rollback tested → feature archived. **Tokens: 28,403 skill-added (+7,691 output); 190,745 harness total; CLI 4,905 B over 76 calls.** Guard tests: 545/544/698 refused (XP_PROTECTED), prod needs dry run + XP_CONFIRM | **Simulated:** 240 scripted identities `skilldemo_1_*` in **development** only (`docs/proof/skill/demo-traffic.mjs`). Left in dev: metric 1565, completed exp 1504, archived feature 307773. CLI v2.0.0 Windows zip sha256-verified, kept in scratch (not committed). **Blocker (minor):** standalone `claude -p` OAuth expired on this machine, so usage was taken from Claude Code subagent runs; reproduce command in demo-run.md. 545/544/698 and `end_screen` untouched (re-checked after run) |

## Verified / Mocked / Failed
| Item | Status | Evidence |
|---|---|---|
| Flagsmith account + 3 envs | ✅ VERIFIED (org 42153 free plan, project 56445, envs 120740/1/2) | setup-log.md #1–3 |
| Managed warehouse (×3) | ✅ auto-created with each env; status still `created`, but it receives events and computes results | setup-log.md #4–6, #13 |
| Flag `end_screen` + variant key `near_miss` | ✅ VERIFIED (feature 305051, option 37020) | setup-log.md #7–8 |
| Metrics ×3 per env | ✅ VERIFIED | setup-log.md #9 |
| Events reach warehouse | ✅ VERIFIED (dev event names include `$flag_exposure`, `replay`) | setup-log.md #13 |
| Experiment started: dev / sim / prod | ✅ dev 543 running · ✅ sim 544 running · ⏳ prod 545 draft | setup-log.md #10–11 |
| Results API real response captured | ✅ VERIFIED (sim: 96 vs 64 players, inference present) | tests/fixtures/results.sim.json |
| Simulation traffic | 160 scripted identities `sim_7_*` in the **simulation** env only (labelled; not players) | scratch script, to be formalised by D as `scripts/simulate.ts` |
| Complete (ship) tested on sim | NOT DONE | — |
| Prod completed on camera | NOT DONE | — |
| Mocks in use | none yet. Any fixture used by UI before real data must be listed here | — |

## Facts verified so far
- Flagsmith OpenAPI (fetched 2026-11-25) has `experiments/{id}/start/`, `/results/`, `/results/refresh/`, `/exposures/`, `/pause/`, `/rollout/` (PATCH) and `/complete/` (body `rollout_decision: control|variant|disable`, `rollout_variant`).
- The OpenAPI results schema: `variants[{variant,evaluations,conversions,conversion_rate}]`, `statistics{p_value,significant,chance_to_win,lift,winner,recommendation,sample_size_warning}`. To be confirmed with a real response.
- Docs: events are batched every 10 s and dropped if still buffered on exit; the first warehouse event can take hours; results refresh at most every 5 min; a variant needs ≥ 50 identities (≥ 5 conversions for occurrence) before it is judged.
- Rules: hacking runs Nov 26 08:00 to Nov 29 20:00 IST; one track; a public repo, a README with setup and Flagsmith usage, and a demo video are required.
- `@flagsmith/flagsmith` 12.4.0 `types.d.ts`: `enableEvents` gates `trackEvent`, `trackExposureEvent`, `getExperimentFlag` and `flushEvents` (all marked experimental). **Exposure = `getExperimentFlag()`**, which fires `$flag_exposure` only when the identity is enrolled. Contracts updated to v1.1.
- `@flagsmith/nodejs` 9.3.0 `trackEvent` throws unless `enableEvents` is set or when the event name starts with `$`.
- Next 16.4.6 scaffolds with `cacheComponents: true` and `partialPrefetching: true`. The bundled docs at `node_modules/next/dist/docs/` must be read before writing routes or caching.

## Blockers
- **D dev experiment (closed Thu 17:05 UTC):** 543 was completed with `variant` at 06:09 UTC by a Ship test. The Lead recreated it as **698**. `verify:live --env development` PASS; demo ids unchanged (`qa_probe_dev_1` scorecard, `qa_probe_dev_0` near_miss). Ship tests should target sim, not dev; after any dev reset run `scripts/find-demo-identities.ts`.
- **R1 (closed Wed 22:00):** Experimentation and the managed warehouse work on the free Cloud plan. Results recompute in under 60 s after a refresh.
- **Watch: split balance.** Sim bucketing came out 96/64 (n=160, binomial p≈0.01) and dev 8/16. `srm_p_value` was null. Re-check with real UUID identities. If the imbalance persists, ask in Flagsmith Discord and show `srm_p_value` in the Lab.
- **Security note:** the Organisation API key was pasted into the chat transcript. Rotate it after the hackathon (Organisation Settings → API Keys).
- **Team size unknown:** the plan assumes solo plus parallel Claude Code sessions.

## Traffic log
| Time (PT) | Identities control | Identities near_miss | Source |
|---|---|---|---|
| — | — | — | — |

## Contract changes
- v1.0 (Wed 21:00): initial. It includes `SceneState.leverProgress`, `LabResults.exposures`, and the dev-only `?as`, `?speed` and `window.__gf` hooks.
- v1.2 (Wed 22:05): `LabResults.results` now mirrors Flagsmith's real response (per-metric `variants{n,sum,mean}`, `inference{lift,ciLow,ciHigh,chanceToWin}`, `srmPValue`, `exposuresTimeseries`). There is no winner or recommendation from Flagsmith; the UI derives them. Live IDs are recorded in the contract header.
- v1.1 (Wed 21:40): exposure moves to `recordExposure()` (`getExperimentFlag`) at the first end screen. A Next 16 caching note was added for C. Tailwind uses the `@tailwindcss/turbopack` loader. `src/contracts/*.ts` and `src/flagsmith/names.ts` are written.

## Contract change requests
(agents append here)
- **E, Thu 06:15 PT (§10 `window.__gf`):** add `scene.replay: boolean` (true when `sceneStore.replay` is set) to the development-only `window.__gf`, so E can verify 03 acceptance "only the near_miss arm sets `sceneStore.replay`". Without it, `smoke.spec.ts` arm tests fail with a clear message.
- **A → Lead (route):** please add dev-only `app/dev/scene/page.tsx` = `export { default } from '@/scene/SceneHarness'` (A's scene harness; `?view=story`, `?tier=low|high` pins the tier, `?motion=reduce`, `?webgl=0`). A keeps this file **uncommitted** in its worktree.
- **A → B (story sections):** `useScrollStory` reads `data-station`, optional `data-station-to`, `data-story-start/end` per section. The first section defaults to `top top`; the sticky machine room should use `top top`/`bottom bottom`.
- **A → Lead (stations):** tuned poses live in `src/scene/cameraRig.ts` `STATION_POSES` (+ A-only `shift`, `LAB_POSES`); copy pos/target into `src/contracts/stations.ts` when convenient. Lab room sits at z −2.6 facing −z (camera views it from behind the machine).
- **A → B (layout.ts shape A consumes):** `MARBLE_R, DISC{r,y}, GATE_POS{A,B}, BIN_POS{yellow,white,red}` (bin mouth centre), `BIN_SIZE[w,h,d]`, `HOPPER{pos,exit,r}`, `TRACKS{chute,A_left,A_right,B_left,B_right}` as marble-centre polylines. A draws rails along `CatmullRomCurve3(points,false,'centripetal')`; please sample the same curve (getPointAt by arc length) in the engine so marbles sit on the rails. Steep track ends (drops onto a blade / into a bin) have no rails.
- **A → B (engine):** A calls `engine.startAttract()`, `engine.replay(trace, gate)` returning its length in engine seconds, and needs a speed multiplier (A sets 0.35 for replay and 0 to hold). Adapter: `src/scene/deps.ts`.
- **A → B (Stage props):** `<StageOrPoster mode covered/>`; pass `covered` when an opaque section hides the fixed canvas.

## Setup (skills and tools for the build agents): ✅ installed Wed 21:20
Installed in `gatefall/.claude/skills/` (committed, so every worktree has them). Playwright MCP is configured in `.mcp.json` (`@playwright/mcp@0.0.85`; Claude Code asks to approve the project MCP server on first use).
- emilkowalski_skills → `emil-design-eng`, `animate`, `animation-performance`, `review-animations`, `improve-animations`
- nextlevelbuilder ui-ux-pro-max → `ui-ux-pro-max`
- vercel web-interface-guidelines → `web-interface-guidelines` (command.md as a skill)
- Leonxlnx taste-skill → `taste-skill` (already available globally as design-taste-frontend; the repo copy pins v2 with scripts)
- impeccable, landing-page-design: already installed globally
- Playwright MCP: `claude mcp add playwright -- npx @playwright/mcp@<pinned>`
- Lenis and shadcn zips: library sources for reference only. Install from npm and the shadcn registry.

## Next tasks
See RESUME HERE.
