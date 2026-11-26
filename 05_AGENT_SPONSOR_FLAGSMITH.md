# 05 — Agent D: Flagsmith Experimentation (REQUIRED SPONSOR)

## Mission
Make Flagsmith do real work, and prove it. Set up three environments with a connected warehouse, the multivariate flag, three metrics and the experiment, all from the **Flagsmith CLI and REST API**, with every command logged. Write the browser SDK wrapper that identifies, evaluates and tracks events, the server admin wrapper the API routes use, a simulation script for the labelled Simulation environment, and a `docs/proof/` folder a judge can audit. **Nothing about Flagsmith may be mocked in production.**

## Read First
1. `01_SHARED_CONTRACTS.md` §6–§10.
2. Flagsmith docs: https://docs.flagsmith.com/experimentation/set-up-with-a-coding-agent · /experimentation/create-metrics · /experimentation/create-an-experiment · /experimentation/analyse-an-experiment · /experimentation/connect-a-warehouse · https://docs.flagsmith.com/integrating-with-flagsmith/CLI
3. Reference app: https://github.com/Flagsmith/experimentation-demo-app (read how it calls `trackEvent` and identifies).
4. The OpenAPI (already downloaded at kickoff; re-download): `https://api.flagsmith.com/api/v1/swagger.json`. The experiment paths are listed in contracts §9.

## Dependencies
None upstream. **You are on the critical path for R1 and R2. Start immediately at T+3.** C and B depend on your `admin.ts`, `client.ts` and `names.ts` by T+10.

## Owned Files
`src/flagsmith/**`, `scripts/**`, `docs/proof/**` (shared with E: you write `flagsmith/`, E writes `qa/`), `tests/fixtures/*.json` (real captured responses, redacted)

## Do Not Touch
`app/**`, `src/ui/**`, `src/game/**`, `src/scene/**`, `src/server/**`, `src/contracts/**`.

## API and budget sheet (for every external call)

| Call | Auth | Quota / pricing | Our test budget | Caching | Errors → handling | Fallback | Proof |
|---|---|---|---|---|---|---|---|
| Browser `identify` + flags (edge API) | client env key | Free tier request limits (check the plan page at signup; record the number in PROGRESS) | ≤ 2 per player session | SDK in-memory; `cacheFlags:false` so the variant is fresh | network → `exposed=false`, play continues as control, no events | none needed | HAR showing `identities` 200 |
| Browser `trackEvent` batches | client env key, `enableEvents:true` | counted as events (record the plan limit) | ≤ 4 per run | batched every 10 s; `flushEvents` on hide | 4xx → console.warn in dev only; batch over 2 MiB is impossible at our sizes | none | HAR showing the events POST 2xx/202, and the warehouse `events/` endpoint listing the event names |
| Admin `GET experiment`, `results`, `exposures` | `Authorization: Api-Key <org key>` | Management API rate limit (see system-limits docs; record it) | ~1/min while the Lab is open (60 s cache) | Next data cache 60 s | 401/403 AUTH, 429 RATE_LIMIT, 5xx UPSTREAM | last cached response with its timestamp | JSON saved in docs/proof/flagsmith/ |
| Admin `POST results/refresh` | org key | at most once per 5 min (docs) | ≤ 12/hour | n/a | 429 → retryAfter | wait | JSON |
| Admin `POST experiments/{id}/complete/` | org key | n/a | sim: unlimited (recreate); **prod: exactly 1** | n/a | 409 if completed | Simulation tab | request + response JSON, a dashboard screenshot before and after |
| Node SDK (simulate.ts) | server key `ser.…` (sim env) | events plan limit | ≤ 2,000 events per run of the script | none | log and continue | — | script stdout log |

## Tasks

### [REQUIRED SPONSOR][DEMO CRITICAL] T1 — Account and warehouse (T+3 → T+5)
1. Create a Flagsmith Cloud account (the user signs up and sets the password themselves; the agent never types credentials). Create an organisation and the project **GATEFALL**, with environments `production`, `simulation` and `development` (rename the defaults).
2. Enable the **managed Flagsmith warehouse** in each environment (Environment Settings → Warehouse). Check: `GET /environments/{key}/warehouse-connections/` for each, and save the output to `docs/proof/flagsmith/warehouse-<env>.json`.
3. **If the warehouse or Experimentation is unavailable on this plan:** stop and post in PROGRESS.md "BLOCKER R1" within 15 minutes. Ask in Flagsmith Discord (https://discord.gg/hFhxNtXzgm, #hackathon or #help). The fallback plan is self-hosted Docker Compose (https://docs.flagsmith.com/deployment-self-hosting/hosting-guides/docker#experimentation) with a Cloudflare tunnel. Do not silently continue.
4. Create an Organisation API key (Organisation Settings → API Access) for the server. Store it only in `.env.local` and Vercel env vars.
5. Install the CLI (Windows: `irm https://raw.githubusercontent.com/Flagsmith/flagsmith-cli/main/install.ps1 | iex`), run `flagsmith login`, then `flagsmith init` in the repo (writes `flagsmith.json`; commit it **only if it contains no secrets**; otherwise gitignore it).

### [REQUIRED SPONSOR][DEMO CRITICAL] T2 — Flag, variants, metrics (T+5 → T+7)
Run and save the transcript to `docs/proof/flagsmith/setup-transcript.md` (redact keys):
```bash
flagsmith project list --json
flagsmith environment list --project <id> --json
flagsmith feature create end_screen --value scorecard --enabled
flagsmith feature variant add end_screen --value near_miss --key near_miss --weight 50
flagsmith feature get end_screen --json          # record feature id + mv option id
```
The variation **must** have the key `near_miss`. Then create the 3 metrics in **each** environment via the API (body per the docs `create-metrics`):
```bash
flagsmith api /environments/<envKey>/experiment-metrics/ --method POST --input - <<'JSON'
{ "name": "Replayed", "aggregation": "occurrence", "direction": "up",
  "definition": { "version": 1, "event": "replay" } }
JSON
# repeat for: "Replays per player" (count of replay, up), "Runs finished" (count of run_finished; direction per docs for a guardrail metric)
```
(If the CLI's `api` flags differ, use `curl -H "Authorization: Api-Key $FLAGSMITH_ADMIN_API_KEY"`. Record which one worked.)

### [REQUIRED SPONSOR][DEMO CRITICAL] T3 — Warm the warehouse (T+5, in parallel with T2)
`scripts/warm-events.ts`: with `@flagsmith/nodejs` 9.3.0, identify `warmup_<env>` and `trackEvent('replay', {identifier})`, plus `run_started` and `run_finished`, then `close()`. Run it for each env. Poll `GET warehouse-connections/{id}/` until the status is **Connected**, and `GET .../events/` until the event names appear. Record the timestamps (this measures the R2 latency). Warmup identities are not enrolled, because the experiment doesn't exist yet.

### [REQUIRED SPONSOR][DEMO CRITICAL] T4 — SDK wrappers (T+7 → T+10)
`src/flagsmith/names.ts` exactly as in contracts §6.
`src/flagsmith/identity.ts`: `getOrCreateIdentity()` creates `gf_` plus `crypto.randomUUID()`, kept in localStorage `gf.identity` (try/catch; fall back to an in-memory id with `exposed=false` if storage throws).
`src/flagsmith/client.ts` (browser only, `'use client'` consumers):
```ts
import flagsmith from '@flagsmith/flagsmith';
await flagsmith.init({ environmentID: process.env.NEXT_PUBLIC_FLAGSMITH_ENV_KEY!, enableEvents: true, cacheFlags: false });
// ensureIdentified(traits): await flagsmith.identify(id, { handle, device }); variant = flagsmith.getValue(FLAG_END_SCREEN, { skipAnalytics: true })
// recordExposure(): const f = flagsmith.getExperimentFlag(FLAG_END_SCREEN)  → fires "$flag_exposure" once (verified in 12.4.0 types.d.ts)
//   check the returned flag's experiment metadata (IFlagsmithResponse.flags[].metadata.experiment.in_experiment) and set exposed accordingly
// track*: flagsmith.trackEvent(EV_REPLAY) etc. — only when exposed === true
// flushOnHide: document.addEventListener('visibilitychange', () => document.hidden && flagsmith.flushEvents())
```
**Check the 12.4.0 API names against the installed package's `.d.ts`** (`trackEvent`, `flushEvents`, the init option names) and adjust. Record the check in PROGRESS.
Dev `?as=` override: `scripts/find-demo-identities.ts` evaluates candidate ids with the Node SDK (or `flagsmith evaluate --identity <id>`) in **development** until it finds one per variant, then writes `src/flagsmith/demoIdentities.ts`.
`src/flagsmith/admin.ts` (server only; `import 'server-only'`): typed functions over `fetch(FLAGSMITH_API_URL + path, { headers: { Authorization: 'Api-Key ' + key, 'Content-Type': 'application/json' } })`, each returning `{ status, ms, path, json }`.
`src/flagsmith/mapResults.ts`: maps the real upstream shape to contracts `LabResults.results`. **Write it against the real response captured in T6**, keep the OpenAPI shape as a second fixture, and unit-test both (`node --test`).

### [REQUIRED SPONSOR][DEMO CRITICAL] T5 — Create and start the experiments (by T+15, M1)
After B's `/play` sends events in development and you have seen them in `events/`:
```bash
# per env: create (draft) — body per docs create-an-experiment
curl -X POST -H "Authorization: Api-Key $KEY" -H "Content-Type: application/json" \
  "$API/environments/$ENV/experiments/" -d '{
  "feature": <featureId>, "name": "End-screen near miss",
  "hypothesis": "<exact hypothesis from contracts §6>",
  "metrics": [{"metric": <replayedId>, "expected_direction": "increase"}, {"metric": <replaysCountId>, "expected_direction": "increase"}, {"metric": <runsFinishedId>, "expected_direction": "should_not_decrease"}],
  "experiment_rollout": {"enabled": true, "rollout_percentage": 100,
     "feature_state_value": {"type": "string", "value": "scorecard"},
     "multivariate_feature_state_values": [{"multivariate_feature_option": <mvOptionId>, "percentage_allocation": 50}]}}'
curl -X POST -H "Authorization: Api-Key $KEY" "$API/environments/$ENV/experiments/<id>/start/"
```
(Check the `expected_direction` enum values in the OpenAPI before sending.) Start **development** and **simulation** first, then **production** right before the Vercel prod deploy (T+17). Save every response. Put the ids in `.env.local` and Vercel. Take a dashboard screenshot of the running experiment into `docs/proof/flagsmith/`.

### [REQUIRED SPONSOR] T6 — Capture real responses (T+18 onward)
After the first sim run: `GET results/`, `exposures/` and `experiment/`, saved redacted to `tests/fixtures/results.sim.json`, `exposures.sim.json` and `experiment.sim.json`. These are the fixtures B and C use. Do the same for prod as soon as it computes.

### [DEMO CRITICAL] T7 — Simulation script (T+20)
`scripts/simulate.ts --players 400 --pControl 0.30 --pVariant 0.42 --seed 7` (simulation env only; it **refuses to run** unless the key starts with the sim server key from env and `--env simulation` is passed). For each `sim_<seed>_<i>`: `getIdentityFlags`, read the variant, `trackEvent(run_started)` and `run_finished` with a value, then `replay` with p(variant). Concurrency 8, `close()` at the end, and print a summary table. `npm run sim` and `npm run reset:sim` (complete with `disable`, recreate and start a fresh sim experiment, update env, re-run simulate).

### [REQUIRED SPONSOR] T8 — Proof pack (M4)
`docs/proof/flagsmith/README.md` with a table: each sponsor feature → the file proving it (CLI transcript, metric JSON, experiment JSON, results JSON prod and sim, complete JSON, before/after dashboard screenshots, a HAR excerpt of identify + events from E). It is linked from the main README "How we use Flagsmith".

## Contracts
Produces `names.ts`, `client.ts` API, `admin.ts` API, `mapResults.ts`, the fixtures, and the env var values. Requests: none.

## Tests
- `node --test src/flagsmith/__tests__` (mapResults with both fixtures; identity fallback).
- A live check script, `scripts/verify-live.ts --env development`: identify a fresh id, evaluate the flag, send `replay`, flush, then poll `events/` until the name shows. It prints PASS/FAIL with timings. E runs it at each merge point.

## Acceptance
- [ ] 3 envs, warehouse **Connected** in all 3 (JSON proof).
- [ ] Flag `end_screen` with variant key `near_miss`; 3 metrics per env; experiments running in dev, sim and prod.
- [ ] Real results JSON captured from sim (and prod once computed); the mapper is tested against them.
- [ ] `verify-live` PASS on dev and prod (prod with a single identity `qa_probe_<date>`, documented as the team's only prod identity).
- [ ] No secrets in the repo (`git grep -nE "ser\.|Api-Key [A-Za-z0-9]"` is empty).

## Handoff
Fill in the "How we use Flagsmith" section in README.md. Keep PROGRESS.md "Verified / Mocked / Failed" honest for every Flagsmith item.

## Paste-Ready Prompt
```
You are Agent D (Flagsmith Experimentation, REQUIRED SPONSOR) for GATEFALL, worktree branch
agent/d-flagsmith. Read 01_SHARED_CONTRACTS.md §6-§10 and 05_AGENT_SPONSOR_FLAGSMITH.md fully, then
the Flagsmith docs pages listed in Read First. You are on the critical path: do T1+T3 now. Never type
the user's credentials; ask the user to sign up and paste keys into .env.local themselves. Use the
Flagsmith CLI and REST API (not the MCP server, it cannot start experiments). Edit ONLY
src/flagsmith/**, scripts/**, docs/proof/flagsmith/**, tests/fixtures/**. Save every command
transcript and real response (redacted) under docs/proof/flagsmith/. If Experimentation or the
warehouse is unavailable, write "BLOCKER R1" in PROGRESS.md immediately and stop that thread. Verify
the 12.4.0 SDK method names against node_modules types. Update PROGRESS.md (verified/mocked/failed)
and commit with the repo attribution lines.
```
