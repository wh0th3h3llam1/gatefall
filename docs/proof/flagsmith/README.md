# Flagsmith proof index

Every file below is a real API response or script output, with env keys and the admin key redacted (`***`).

| Sponsor feature | Proof |
|---|---|
| Project, 3 environments, managed warehouse | [setup-log.md](setup-log.md) #1-6, `api/env-*.redacted.json`, `api/whget-*.redacted.json` |
| Multivariate flag `end_screen` + variant key `near_miss` | `api/feature.redacted.json`, `api/mvopt.redacted.json` |
| 3 metrics per env (Replayed occurrence = primary) | `api/metric-*.redacted.json` |
| Experiments created and started (dev, sim; prod draft) | `api/exp-*.redacted.json`, `api/start-*.redacted.json` |
| Real results / exposures / experiment responses | `../../../tests/fixtures/*.json` (sim with inference, dev below threshold, prod not computed) |
| Browser SDK identify, exposure (`getExperimentFlag`), events, warehouse ingestion | [verify-live-simulation.json](verify-live-simulation.json) (PASS), `verify-live-development.json` |
| SIMULATED traffic (simulation env only) | `simulate-<seed>.json` |
| Reset / recreate rehearsal experiment | `api/reset-<env>-*.redacted.json` (written by `scripts/reset-sim.ts --yes`) |
| Remote control features `demo_mode`, `site_banner`, `demo_speed` (M7) | [setup-log.md](setup-log.md) #17-20, `api/feature-*.redacted.json` |
| Ship (`complete`) on sim and prod, dashboard screenshots, HAR excerpt | TODO (C ship route, E HAR, prod at M6) |

Scripts: `npm run verify:live -- --env development|simulation`, `npm run sim`, `npm run reset:sim`, `scripts/find-demo-identities.ts`.
