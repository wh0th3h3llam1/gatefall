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
