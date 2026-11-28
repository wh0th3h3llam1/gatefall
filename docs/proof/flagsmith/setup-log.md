# Flagsmith setup log (real calls)

Run by the Lead on **Wed Nov 25 21:50–21:55 PT (Nov 26 05:50–05:55 UTC)** against `https://api.flagsmith.com/api/v1`. Auth is the Organisation API key (`Authorization: Api-Key ***`). Every response is saved in [`api/`](api/) with env keys redacted as `***`.

| # | Call | Status | Result | Proof file |
|---|---|---|---|---|
| 1 | `GET /organisations/` | 200 | org 42153, plan **free** | — |
| 2 | `POST /projects/` `{name:"GATEFALL"}` | 201 | project **56445** | — |
| 3 | `POST /environments/` ×3 | 201 | production **120740**, simulation **120741**, development **120742** | `env-*.redacted.json` |
| 4 | `POST …/warehouse-connections/` `{warehouse_type:"flagsmith"}` | 409 | "already has an active warehouse connection": a **managed warehouse is auto-created with each environment on the free plan** | `wh-*.redacted.json` |
| 5 | `GET …/warehouse-connections/` | 200 | connections 12729 / 12730 / 12731, `warehouse_type: flagsmith`, status `created` | `whget-*.redacted.json` |
| 6 | Node SDK 9.3.0 warm-up (`enableEvents`): `run_started`, `run_finished`, `replay` per env | flushed | `total_events_received: 3` in each env within seconds | — |
| 7 | `POST /projects/56445/features/` `end_screen` MULTIVARIATE, initial `scorecard` | 201 | feature **305051** | `feature.redacted.json` |
| 8 | `POST …/features/305051/mv-options/` `near_miss`, key `near_miss`, default 0% | 201 | mv option **37020** | `mvopt.redacted.json` |
| 9 | `POST …/experiment-metrics/` ×3 per env | 201 | prod 536/537/538 · sim 539/540/541 · dev 542/543/544 (Replayed occurrence ↑ · Replays per player count ↑ · Runs finished count ↑) | `metric-*.redacted.json` |
| 10 | `POST …/experiments/` (100% rollout, 50/50, control `scorecard`) | 201 | dev **543**, sim **544**, prod **545** (status `created`) | `exp-*.redacted.json` |
| 11 | `POST …/experiments/543/start/`, `…/544/start/` | 200 | **dev and sim running**. Prod 545 stays a draft until the Vercel production deploy. | `start-*.redacted.json` |
| 12 | Node SDK `getExperimentFlag('end_screen', qa_probe_dev_0..23)` + events | ok | bucketing 8 scorecard / 16 near_miss; demo ids `qa_probe_dev_1` (scorecard), `qa_probe_dev_0` (near_miss) | — |
| 13 | `GET …/warehouse-connections/12731/events/` | 200 | dev event names: `run_finished`, `$flag_exposure`, `replay`, `run_started` | — |
| 14 | `GET …/experiments/543/results/` and `/exposures/` | 200 | `{"results": null}` / `{"exposures": null}` (not computed yet) | — |
| 15 | `POST …/543/results/refresh/` and `/exposures/refresh/` | **202** | async; empty body | `refresh-DEV.redacted.json` |
| 16 | Vercel production deploy (https://gatefall.vercel.app), then `POST …/experiments/545/start/` (Fri Nov 27 20:34:20 UTC) | 200 | **prod 545 running**. The live `/api/lab/results?source=real` reports `running` after a refresh (202). | `start-REAL.redacted.json` |
| 17 | `POST /projects/56445/features/` `demo_mode` STANDARD, `default_enabled: true`, no value (Fri Nov 27, M7, `scripts/create-remote-flags.ts --yes`) | 201 | feature **307851**: shows the "Run the demo" button | `feature-demo_mode.redacted.json` |
| 18 | `POST /projects/56445/features/` `site_banner` STANDARD, `default_enabled: false`, `initial_value: ""` | 201 | feature **307852**: page-top notice (remote config) | `feature-site_banner.redacted.json` |
| 19 | `POST /projects/56445/features/` `demo_speed` STANDARD, `default_enabled: true`, `initial_value: "1"` | 201 | feature **307853**: demo-only marble speed (remote config, clamped 0.5 to 3 in `remote.ts`) | `feature-demo_speed.redacted.json` |
| 20 | `GET edge…/flags/` with each env's client key | 200 | production, simulation, development all serve `demo_mode=true/null`, `site_banner=false/""`, `demo_speed=true/1` (the API returns `1` as a number) | n/a |

## API shapes that differ from the OpenAPI (mapper must handle them)
- `results/` returns `{"results": null}` before computation, wrapped in a `results` key, not the bare `ExperimentResults` object.
- `exposures/` returns `{"exposures": null}` the same way.
- Both refresh calls return **202 Accepted** with an empty body.
- In the experiment rollout, `feature_state_value` must be `{"type": "string", "value": "scorecard"}`. `"unicode"` is rejected with a 400.
- `expected_direction` values: `increase | decrease | not_increase | not_decrease`. Metric `direction`: `up | down | informational`.
