# API proof (Agent C), captured Wed Nov 25 2026, ~22:07–22:10 PT

These are real responses from `npm run dev -- --port 3302` in the `agent/c-api` worktree. Every file has the curl command, the response headers and the body. A script scrubbed env keys, the admin key, the passcode and the `gf_op` cookie value to `***`. Flagsmith already returns paths as `/environments/***/…`.

| File | Route | Result |
|---|---|---|
| `config.txt` | GET /api/config | 200 PublicConfig |
| `health.txt` | GET /api/health | 200 `{ok,envLabel,commit}` |
| `results-sim.txt` | GET /api/lab/results?source=sim | 200, sim experiment 544, real results mapped (Replayed 96 vs 64) |
| `results-real-not-computed.txt` | GET /api/lab/results?source=real | 200, prod 545 (draft): `results:null`, `NOT_COMPUTED`, raw `exposures` |
| `results-400.txt` | GET /api/lab/results?source=bogus | 400 |
| `refresh-403-no-origin.txt` | POST /api/lab/refresh (no Origin) | 403 |
| `refresh-sim-202.txt` | POST /api/lab/refresh?source=sim | 200 `{ok:true, upstreamStatus:202}` |
| `refresh-sim-again.txt` | same, immediately after | 429 `{ok:false, upstreamStatus:429, retryAfterS:300}` |
| `operator-401-wrong.txt` | POST /api/lab/operator, wrong passcode | 401 |
| `operator-429-after-5-wrong.txt` | 6th wrong try from one IP | 429 + `Retry-After` |
| `operator-200.txt` | right passcode | 200 + `Set-Cookie: gf_op=***; Path=/api/lab; Max-Age=14400; HttpOnly; Secure; SameSite=Strict` |
| `ship-401-no-cookie.txt` | POST /api/lab/ship, no cookie | 401 `NOT_OPERATOR` |
| `ship-401-forged-cookie.txt` | forged cookie | 401 `NOT_OPERATOR` |
| `ship-403-cross-origin.txt` | `Origin: https://evil.example` | 403 `NOT_OPERATOR` |
| `ship-400-no-confirm.txt` | `confirm: "ship"` (wrong case) | 400 `CONFIG` |
| `ship-dev543-200.txt` | **DEVELOPMENT experiment 543** | 200, `complete/` 200, rollout_variant 37020 |
| `ship-dev543-repeat-409.txt` | the same ship repeated | 409 `ALREADY_COMPLETED` |
| `results-dev543-after-ship.txt` | results right after the ship | `status: completed`, `rolloutDecision: variant` (cache tag invalidated) |

**Read the `dev543` files with this in mind.** They say `source=sim`, but they are DEVELOPMENT data. For the Ship test only, a temporary `.env.development.local` pointed both sources at the development env, experiment 543. It was deleted afterwards. `complete` was never called on sim 544 or prod 545.

## Curl examples (keys redacted)
```bash
curl -s localhost:3000/api/config
curl -s "localhost:3000/api/lab/results?source=sim"
curl -s -X POST -H "Origin: http://localhost:3000" "localhost:3000/api/lab/refresh?source=sim"
curl -s -c jar -X POST -H "Origin: http://localhost:3000" -H "Content-Type: application/json" \
  -d '{"passcode":"***"}' localhost:3000/api/lab/operator
curl -s -b jar -X POST -H "Origin: http://localhost:3000" -H "Content-Type: application/json" \
  -d '{"decision":"variant","confirm":"SHIP"}' "localhost:3000/api/lab/ship?source=sim"
```
