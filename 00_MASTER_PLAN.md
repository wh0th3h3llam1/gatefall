# 00 — Master Plan: GATEFALL

**Event:** Toggle Wars, the Flagsmith Experimentation Hackathon (WeMakeDevs), online.
**Track:** 01, Test Something Real ($2,000). We enter one track only (Rule 05).
**Window:** Nov 26 08:00 IST to **Nov 29 20:00 IST**, which is **Nov 25 18:30 PT to Nov 29 06:30 PT**. Late entries are refused.
**Plan written:** Nov 25 21:00 PT (T+2.5h). Times below are Pacific, with T = hours since kickoff.
**Submission:** public GitHub repo, a README (setup steps plus how Flagsmith is used), and a demo video (Rule 08).

---

## 1. The hook

> **You are the feature flag.** GATEFALL is a 45-second marble machine. You flip two gates to sort a falling stream of marbles into their bins, the same way a flag routes traffic. Every run is enrolled in a **real Flagsmith experiment**: half the players see a plain scorecard, half see a slow-motion replay of the marble they lost by the smallest margin. Does a near miss make you play again? Real players answer it, Flagsmith's Bayesian engine judges it, and a brass lever in the same machine ships the winner.

The 15-second video hook: *"Every game studio argues about end screens. We let real players settle it, with one Flagsmith flag. This is GATEFALL."*

## 2. Scope

### [DEMO CRITICAL]
1. `/play`: a 45 s game with 2 gates, 3 bins and a rising marble rate. Keyboard, mouse and touch input. Countdown, HUD, end screen.
2. The real experiment: multivariate flag `end_screen` (`scorecard` vs `near_miss`), identify on the first Play, events `run_started`, `run_finished` and `replay`. The experiment starts in production on **Nov 26 by 12:00 PT**.
3. `/lab`: real results from the Flagsmith results API. Glass towers fill with one marble per enrolled player, conversions are yellow, "chance to be best" is printed on the cams. A **Proof drawer** shows the raw JSON, request path, status and timestamp.
4. The **Ship lever**: an operator-only drag, click or keyboard action, then a confirm dialog that shows the exact API call, then `POST /experiments/{id}/complete/`. The flag now serves the winner, and the UI and machine change state.
5. `/` story page: a fixed 3D canvas whose camera Lenis + ScrollTrigger flies through the machine's 5 stations. It also has 7 sections (§2 of UI_SPEC.md) and colour by chapter.
6. Real traffic: deployed on Vercel by T+17 with a sharing push. The target is **≥ 120 identities per arm** by Nov 29 00:00 PT.
7. Fallbacks for reduced motion, low GPU and no WebGL. Loading, empty, error and "collecting data" states.

### [REQUIRED SPONSOR] — Flagsmith Experimentation
Flag, metric, split, results and ship are all real calls, shown in the UI and logged in `docs/proof/`. Nothing about Flagsmith is mocked. The **Simulation** environment is real Flagsmith fed by scripted identities, always labelled "Simulated traffic". It is never presented as real players.

### [POLISH] (only after M3)
Sound toggle (clacks, off by default) · share card PNG of your run · `?as=` demo identities · sounds on lever · OG image · subtle camera sway on pointer (story mode only).

### [CUT] (do not start)
Leaderboard or database · accounts · a third gate · Rapier physics (the engine is a deterministic path sim) · mobile-specific 3D layout beyond "it plays" · i18n · Track 02/03 features.

## 3. How we map to the judging

| Judge criterion | How GATEFALL scores | Evidence in video |
|---|---|---|
| Use of Flagsmith (core?) | The flag decides what every player sees. Events from real play. Results API drives the Lab. The Ship lever completes the experiment through the API. All four of the event's "rounds" happen inside the product. | Proof drawer JSON, Flagsmith dashboard cut-ins, network panel |
| Impact | Game and interactive teams A/B test end screens and retention mechanics all the time. This is a reusable pattern: `src/flagsmith/*` plus the Lab is a drop-in "experiment room" for any Flagsmith experiment. | README "Reuse it" section |
| Creativity | The player *is* the flag. The experiment is visualised in the same machine that generated the data. | 3D reveal, towers, lever |
| Demo video | Problem, then a run in each arm, then real results, then a live ship, in 2 minutes. | §8 |
| Track 01 bullets | One experiment. Written hypothesis. Versions behind a flag. Metric from real events. Results explained with the credible interval, plus an honest "inconclusive" if that is the outcome. | Lab "What this means" paragraph |

## 4. Statistics, honestly

- If the baseline replay rate is about 30%, detecting +10 points needs about 350 players per arm (frequentist, 80% power). With ~120 per arm we can detect about +17 points. The near-miss treatment is chosen because its plausible effect is large.
- The Lab **never** claims a winner Flagsmith hasn't declared. It shows Flagsmith's `chance_to_win`, `lift`, `recommendation` and `sample_size_warning` verbatim, then one plain-English sentence (template in 03_AGENT_FRONTEND.md §5).
- Below 50 identities per variant, Flagsmith shows "Collecting data". Our UI says the same and shows the counts we have.

## 5. Risks and mitigations

| # | Risk | Prob | Impact | Mitigation | Owner |
|---|---|---|---|---|---|
| R1 | Experimentation or the managed warehouse is unavailable on our Cloud plan | M | Fatal | **First action, T+3h:** create the account, enable the managed warehouse in all 3 envs, run `GET warehouse-connections/`. If blocked, ask in Flagsmith Discord within the hour. Fallback: self-host with Docker Compose (experimentation included by default), backed by a public tunnel for prod traffic. | D |
| R2 | The first event takes "up to a few hours" to process | H | High | Send a test `replay` event from a curl/Node script in hour 1, so the warehouse is Connected before the deploy. | D |
| R3 | Not enough real players | H | High | Deploy by T+17. A sharing push in 4 waves (§7). Results are explained honestly even if inconclusive. | Lead |
| R4 | The results API shape differs from the OpenAPI | M | Med | Capture a real response on day 1 into `tests/fixtures/results.real.json`. The mapper is isolated. | D |
| R5 | 3D performance on judges' laptops | M | High | Instanced marbles, Lightformer environment (no HDR download), DPR cap 1.75, PerformanceMonitor → low tier, no post-processing. | A |
| R6 | Team or self traffic polluting production | M | Med | Production key only on the Vercel prod deploy. Playwright uses dev. Identities from the team's browsers are never on prod. | C/E |
| R7 | Completing the prod experiment too early | L | High | Ship is rehearsed only in Simulation. Prod is completed **once**, on camera, Nov 29 ~03:00 PT. | Lead |
| R8 | Rule 04 (no pre-kickoff code) | — | — | All code and design assets are created after Nov 25 18:30 PT. The plan docs are notes. | All |

## 6. Schedule and merge points (Pacific time)

| When | T | Milestone | Must be true |
|---|---|---|---|
| Wed 21:00 | +2.5 | **Plan** | These docs exist (✅). |
| Wed 23:30 | +5 | **M0 Foundations** | Repo on GitHub (public), Next app boots, contracts merged, all deps pinned. Flagsmith: 3 envs, warehouse requested, flag plus mv option, 3 metrics, test event sent. `.env.example` complete. |
| Thu 10:00 | +15.5 | **M1 Playable** | `/play` works end to end with a grey-box machine. The real flag decides the end screen. Events reach Flagsmith (verified in the warehouse events endpoint). Experiment created and **started in production**. |
| Thu 12:00 | +17.5 | **Deploy + traffic wave 1** | Vercel production live. Wave 1 sharing posts. |
| Thu 22:00 | +27.5 | **M2 Story + Lab** | `/` scroll story with the real 3D machine (materials, lighting, camera stations). `/lab` reads real results (sim first, real once computed). Proof drawer. |
| Fri 16:00 | +45.5 | **M3 Ship** | Ship lever end to end in Simulation (complete, recreate, repeat). Reduced motion, low tier, no-WebGL poster. Touch play. Traffic wave 2 and 3. |
| Sat 14:00 | +67.5 | **M4 Freeze** | Features frozen. QA rounds 1–3 (E) and the top-3 defects fixed each round. Perf pass. README complete. |
| Sat 20:00 | +73.5 | **M5 Rehearsal** | Full 2-minute script rehearsed 3 times. **Backup video recorded** (Simulation data, labelled). Wave 4. |
| Sun 02:00 | +79.5 | **M6 Final data** | Refresh prod results, screenshot the Flagsmith dashboard, record the real Lab segment. |
| Sun 03:00 | +80.5 | **Real ship** | Complete the prod experiment on camera with the lever. Verify a fresh identity gets the winner. |
| Sun 05:00 | +82.5 | **SUBMIT** | Video uploaded, README final, repo public, form submitted. That leaves 90 min of buffer before 06:30 PT. |

Sleep windows are the user's call. The agents run in parallel from M0 to M3.

## 7. Traffic plan (real players)

- **The share line:** "45-second marble game where you're the feature flag. Every run is part of a live A/B test — results are public at /lab."
- **Wave 1** (Thu 12:00 PT): WeMakeDevs and Flagsmith Discord (ask a mod which channel allows showcase posts; never spam), LinkedIn, X.
- **Wave 2** (Thu 20:00 PT, India morning): the same channels with a progress update ("212 players so far, too close to call").
- **Wave 3** (Fri midday): friends and classmates, plus r/WebGames, only if its self-promo rules allow it.
- **Wave 4** (Sat evening): "final day, results lock Sunday."
- Track the hourly identity count in PROGRESS.md (from the exposures endpoint).

## 8. Demo video — exact 2:00 script (1440×900, 60 fps)

| Time | Screen | Click or action | Voice-over |
|---|---|---|---|
| 0:00–0:15 | `/` hero: the machine on the bottle-green field, marbles pouring | none, attract mode running | the hook line (§1) |
| 0:15–0:35 | Scroll the story: the camera flies hopper → gate → split | scroll slowly; drag the How-it-works slider through 4 stages | "One multivariate flag, `end_screen`, holds two versions. The metric is a real event: did you press Play again?" |
| 0:35–0:55 | `/play` as `demo_control` (dev env), a 10 s excerpt, end screen = scorecard | press F/J (or ← →), finish, show the end screen | "Half the players get a scorecard…" |
| 0:55–1:10 | `/play` as `demo_near_miss`: end screen with a 3D slow-motion replay, "Late by 0.14 s at gate B" | finish a run | "…half see the marble they almost saved." |
| 1:10–1:35 | `/lab` Real tab: the towers fill, the cams print chance to be best, the "What this means" sentence | open the **Proof** drawer; cut 3 s to the Flagsmith dashboard of the same experiment | "These are real players. These are Flagsmith's numbers, straight from its results API." |
| 1:35–1:52 | Pull the Ship lever: the dialog shows `POST …/complete/ {rollout_decision:"variant"}`, type SHIP, confirm | the lever drops; the towers seal; the badge reads "Shipped: near_miss" | "Ship the winner with the same flag. No redeploy." |
| 1:52–2:00 | A fresh incognito `/play` shows the winner by default; the footer wordmark | — | "GATEFALL. Built on Flagsmith Experimentation." |

If prod is inconclusive, 1:10–1:52 says so plainly ("82% chance, not yet 95%: Flagsmith says keep collecting") and ships through the **Simulation** tab, with that label visible.
**Backup recording:** Sat 20:00, every segment recorded with Simulation data, labelled.
**Reset:** `npm run reset:sim` (D) completes the sim experiment, recreates it, and re-runs `simulate.ts --players 400`.

## 9. Agent roster

| Agent | File | Scope | Worktree branch |
|---|---|---|---|
| A | 02_AGENT_3D_UI.md | scene, materials, camera, motion system, tokens, motif | `agent/a-3d` |
| B | 03_AGENT_FRONTEND.md | routes, DOM screens, game engine, stores, wiring | `agent/b-front` |
| C | 04_AGENT_BACKEND.md | API route handlers, operator auth, caching | `agent/c-api` |
| D | 05_AGENT_SPONSOR_FLAGSMITH.md | Flagsmith account, CLI setup, SDK wrappers, sim script, proof | `agent/d-flagsmith` |
| E | 06_AGENT_QA_DEMO.md | Playwright MCP and CLI QA, screenshots, perf, rehearsal | `agent/e-qa` |
| Lead | this file | contracts, scaffold, merges, traffic, video | `main` |

**Lead's T+3h scaffold (before the agents start):** `create-next-app` (TS, App Router, Tailwind v4, no src alias changes). Pin every version from 01 §1. Create the empty owned folders with `.gitkeep`. Write `src/contracts/*` exactly as specified. Add `.env.example`, `.gitignore` and an MIT `LICENSE`. Run `git init`, push a public GitHub repo, then create the 5 worktrees.
