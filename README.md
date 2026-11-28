# GATEFALL

**A 45-second marble machine where you are the feature flag. Every run is part of a live Flagsmith A/B test.**

Built for **Toggle Wars, the Flagsmith Experimentation Hackathon** (WeMakeDevs, Nov 26–29 2026), Track 01: Test Something Real.

> Status: in development. See `PROGRESS.md`. Sections marked *(fill at M4)* are completed before submission.

---

## The experiment

| | |
|---|---|
| **Hypothesis** | If the end screen replays the marble you lost by the smallest margin, more players start another run, because a near miss reads as "almost" rather than "failed". |
| **Flag** | `end_screen` (multivariate). Control `scorecard`, variant `near_miss` (key `near_miss`) |
| **Split** | 100% of players who press Play, 50 / 50, bucketed per identity by Flagsmith |
| **Primary metric** | **Replayed**: occurrence of the event `replay`, fired only by the end-screen Play Again button |
| **Secondary / guardrail** | Replays per player (count of `replay`) · Runs finished (count of `run_finished`, should not decrease) |
| **Players** | Real visitors to the production site. Anonymous identity `gf_<uuid>`, no account |
| **Result** | *(fill at M6: Flagsmith's chance to be best, lift, players per arm, and what we shipped)* |

## How we use Flagsmith

1. **Feature flag:** `end_screen` decides which end screen each player sees (`@flagsmith/flagsmith` 12.4, remote evaluation, `identify()` on the first Play).
2. **Events:** `run_started`, `run_finished` (value = score) and `replay` go through `flagsmith.trackEvent()` into the managed Flagsmith warehouse.
3. **Experimentation:** the experiment, metrics and split were created with the Flagsmith CLI and the REST API. The transcript is in `docs/proof/flagsmith/setup-transcript.md`.
4. **Results API:** `/lab` reads `GET /experiments/{id}/results/` server-side and shows the raw JSON in the Proof drawer.
5. **Ship the winner:** the Lab's lever calls `POST /experiments/{id}/complete/` with `rollout_decision`. That ends the experiment and serves the winner on the same flag, with no redeploy. A human approves it by typing SHIP.
6. **Environments:** `production` (real players only), `simulation` (scripted identities, **always labelled "Simulated traffic"**, used for rehearsal), `development` (team and tests).

Proof index: `docs/proof/flagsmith/README.md` *(fill at M4)*.

## Run it locally

Requires Node 22+ and a Flagsmith account with Experimentation and the managed warehouse enabled.

```powershell
git clone https://github.com/wh0th3h3llam1/gatefall.git
```
```powershell
cd gatefall
```
```powershell
npm ci
```
```powershell
Copy-Item .env.example .env.local
```
Fill `.env.local` (see below), then:
```powershell
npm run dev
```
Open http://localhost:3000 (story), /play (game) and /lab (results).

### Environment variables
| Key | Where | What |
|---|---|---|
| `NEXT_PUBLIC_FLAGSMITH_ENV_KEY` | browser | client-side key of the environment this build talks to |
| `NEXT_PUBLIC_GF_ENV_LABEL` | browser | `production`, `simulation` or `development` |
| `NEXT_PUBLIC_SITE_URL` | browser | origin, used for the same-origin checks |
| `FLAGSMITH_API_URL` | server | `https://api.flagsmith.com/api/v1/` or your self-hosted API |
| `FLAGSMITH_ADMIN_API_KEY` | server | Organisation API key (never exposed to the browser) |
| `FLAGSMITH_ENV_KEY_REAL` / `_SIM` | server | env keys used in admin paths |
| `FLAGSMITH_EXPERIMENT_ID_REAL` / `_SIM` | server | experiment ids |
| `FLAGSMITH_VARIANT_OPTION_ID_REAL` / `_SIM` | server | multivariate option id of `near_miss` |
| `FLAGSMITH_SERVER_KEY_SIM` | scripts | server-side key for `npm run sim` |
| `OPERATOR_PASSCODE`, `OPERATOR_COOKIE_SECRET` | server | protect the Ship lever |

### Set up Flagsmith from scratch
See `scripts/setup-flagsmith.md`: create the 3 environments, enable the warehouse, run `flagsmith feature create` / `feature variant add`, create the metrics and experiment via the API, then start it.

### Scripts
| Command | What |
|---|---|
| `npm run dev` / `build` / `start` | Next.js |
| `npm run sim` | sends labelled simulated players to the **simulation** environment only |
| `npm run reset:sim` | completes and recreates the simulation experiment, then re-runs `sim` |
| `npm test` | unit tests (`node --test`) |
| `npx playwright test` | E2E, visual and API suites (development keys only) |

## Demo
- Video: *(link at submission)*
- 2-minute script: `00_MASTER_PLAN.md` §8.
- Live site: *(Vercel URL)*. `/lab` shows the real experiment.

## Reuse it
`src/flagsmith/` (browser wrapper, admin wrapper, results mapper) plus `/lab` and `app/api/lab/*` form a drop-in "experiment room" for any Flagsmith experiment. Change `names.ts` and the env vars, and you get a results page with raw-JSON proof and a human-approved ship action.

## Limitations (honest)
- Sample size: with ~100–300 players per arm, only large effects reach Flagsmith's 95% bar. The Lab says so in plain words.
- The Simulation tab is scripted traffic on real Flagsmith. It is labelled everywhere and never counted as players.
- The operator rate limit is in memory (it resets on a serverless cold start).
- Desktop first. Phones can play (touch gate buttons), but the story page is tuned for 1280–1440 px.
- Experimentation is a Flagsmith beta. API shapes were verified against real responses on *(date)*.

## Credits and licences
Code: MIT. three.js, React Three Fiber and drei (MIT). GSAP (standard no-charge licence). Lenis (MIT). Motion (MIT). Radix and shadcn (MIT). Fonts: League Spartan and Figtree (SIL OFL 1.1). All 3D geometry is procedural. Design guidance: taste-skill, Emil Kowalski's skills, Vercel Web Interface Guidelines, ui-ux-pro-max, impeccable.

## Track 04: Agent Skill
**[`skills/flagsmith-experiment-rollout/`](skills/flagsmith-experiment-rollout/SKILL.md)** takes a coding agent through a whole Flagsmith job with the official `flagsmith` CLI (v2.0.0). It sets up an experiment, proves the result, rolls the winner out to everyone and leaves a trail. It follows the Agent Skills spec: `SKILL.md` (frontmatter `name` + `description`) plus `scripts/` and `references/`.

**What it does:** the CLI has no experiment commands, so the skill drives the Experiments Admin API through `flagsmith api` with the CLI's own credentials. Flags, features and evaluation go through the native commands (`flag get`, `eval --test`, `feature update --archive`). The ship rule runs inside the CLI's `--jq` ([`results.jq`](skills/flagsmith-experiment-rollout/scripts/results.jq)), so the agent receives one verdict line instead of the raw results payload.

**Install:**
1. Get `flagsmith` v2 from [the releases](https://github.com/Flagsmith/flagsmith-cli/releases) and check it against `checksums.txt`. We used `flagsmith_2.0.0_windows_amd64.zip` (sha256 `e4f5b33d…6e19`).
2. Copy the skill folder into `.claude/skills/` (or your agent's skills folder).
3. Set `FLAGSMITH_API_KEY` (the Admin key) or run `flagsmith login`. Windows needs Git Bash.

**Workflow** (each step is `bash scripts/xp.sh -p <project> -e <env> <step>`, and each prints one JSON line):

| # | Step | CLI underneath |
|---|---|---|
| 1 | `preflight <feature>`: auth, environment, multivariate with a keyed variant, no open experiment | `auth status`, `feature get`, `flag get`, `api …/experiments/` |
| 2 | `metric <event>`, then `create <feature> <variant> <metric:dir> <name> <hypothesis>`: 50/50, 100 % | `api …/experiment-metrics/`, `api …/experiments/ -X POST` |
| 3 | `start <exp>`, then `exposure <feature> <exp>`: 20 probe evals plus SDK-recorded exposures | `api …/start/`, `eval --identity` |
| 4 | `results <exp>`: refresh, wait for `as_of`, return `{n, mean, lift, ctw, srm, verdict}` | `api …/results/refresh/`, `api …/results/ --jq "$(results.jq)"` |
| 5 | decide: `SHIP_VARIANT` only if chance_to_win ≥ 0.95, SRM p ≥ 0.01, ≥ 50 per arm and no guardrail hurt | (inside `--jq`) |
| 6 | `complete <exp> <feature> variant\|control\|disable`, then `verify <feature> <value>` | `api …/complete/`, `flag get`, `eval --test` ×5 |
| 7 | decision record with the before/after flag state and a rollback command; `cleanup <feature>` | `flag update --value --weight`, `feature update --archive` |

**Safety rules:**
- Non-production by default.
- Every change is a **dry run unless `--execute`**, and the dry run prints the exact CLI call.
- Production or project-wide changes also need `XP_CONFIRM=<token>`, which the agent may only set after the user says yes. The plan must also match the hash of the dry run the user saw.
- It only completes the experiment the user named, and only when the feature matches and the experiment is running.
- It refuses to ship a variant against the verdict unless the user's override is recorded.
- `XP_PROTECTED` lists experiment ids it never mutates.
- Keys stay in variables, and every CLI byte passes through a redactor. The CLI's own ✓ lines print environment keys, and those are redacted too.

Refusals are shown in [`docs/proof/skill/guard-tests.txt`](docs/proof/skill/guard-tests.txt).

**Demo (development environment, throwaway feature `skill_demo_cta`, simulated traffic, Nov 27):** three fresh agents ran the job from `SKILL.md` alone.
1. Set up and started experiment 1504.
2. Got `SHIP_VARIANT` (124 vs 116 identities, conversion 0.234 → 0.414, lift +76.9 %, chance_to_win 0.986), completed with `variant` and verified `try_free` for 5 identities.
3. Archived the feature.

**Token count:** **28,403 tokens** of context added by the skill for the whole job, on top of the agent's ~53.5k-token base prompt, plus **7,691 output tokens**. The harness reports 190,745 subagent tokens across the 3 runs, and the CLI returned 4,905 bytes over 76 calls. The full table, redacted outputs and final flag state are in [`docs/proof/skill/demo-run.md`](docs/proof/skill/demo-run.md). The standalone `claude -p` run couldn't authenticate on this machine, so the numbers come from Claude Code subagent runs; the file explains this and gives the command to reproduce.

**Files:** [`SKILL.md`](skills/flagsmith-experiment-rollout/SKILL.md) · [`scripts/xp.sh`](skills/flagsmith-experiment-rollout/scripts/xp.sh) · [`scripts/results.jq`](skills/flagsmith-experiment-rollout/scripts/results.jq) · [`references/cli-calls.md`](skills/flagsmith-experiment-rollout/references/cli-calls.md) · [`references/troubleshooting.md`](skills/flagsmith-experiment-rollout/references/troubleshooting.md) · proof in [`docs/proof/skill/`](docs/proof/skill/).
