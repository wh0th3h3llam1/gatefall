# 04 — Agent C: API Route Handlers, Operator Auth, Caching

## Mission
Build a thin, safe server layer. Proxy Flagsmith's admin API (results, refresh, complete) without ever exposing the admin key, guard the Ship action behind an operator cookie plus a typed confirmation, and return responses that carry **proof**: the upstream path, status, timing and raw JSON. There is no database. This should be small and solid.

## Read First
`01_SHARED_CONTRACTS.md` §7–§9 and §11 · `05_AGENT_SPONSOR_FLAGSMITH.md` (the admin wrapper you call) · skill **security-and-hardening** (installed) for the cookie, passcode and rate limit · skill **api-and-interface-design** for error shapes.

## Dependencies
D's `src/flagsmith/admin.ts` (`getExperiment`, `getResults`, `refreshResults`, `getExposures`, `completeExperiment`) and `mapResults.ts`. Until they land (target T+10), call `fetch` directly behind a local `adminStub` with the same signatures, and switch at merge.

## Owned Files
`app/api/**`, `src/server/**`, `.env.example` (shared with the Lead: you add keys, never remove them), `vercel.json` (if needed)

## Do Not Touch
`app/(pages)`, `src/ui/**`, `src/game/**`, `src/scene/**`, `src/flagsmith/**`, `src/contracts/**`, `tests/**`.

## Tasks
**[DEMO CRITICAL] T1 — Config and health (T+6)**
- `GET /api/config`: build `PublicConfig` from env plus names.ts; `operatorEnabled = !!OPERATOR_PASSCODE`. `export const dynamic = 'force-dynamic'` is not needed; revalidate 300.
- `GET /api/health`: `{ ok, envLabel, commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0,7) ?? 'local' }`.

**[DEMO CRITICAL] T2 — Results proxy (T+12)**
- `GET /api/lab/results?source=real|sim`: validate `source` with zod (400 otherwise). Resolve `{envKey, experimentId}` from env (missing → `error.code='CONFIG'`, 200 with `results:null`, so the UI can render an explanation).
- Call `getExperiment` and `getResults` in parallel; time each; map with `mapResults`. A null or empty results body → `NOT_COMPUTED`. Also call `getExposures` when results are null, so the UI can show enrolled counts (`LabResults.exposures`, contract v1.0).
- Redact the env key in `upstream.path` (`/environments/***/experiments/42/results/`).
- Cache: `fetch(url, { next: { revalidate: 60, tags: [`results-${source}`] } })`.
- Errors: 401/403 → `AUTH`; 429 → `RATE_LIMIT`; network or 5xx → `UPSTREAM` with the status. Always return the JSON envelope; return HTTP 502 only when the experiment call itself fails.

**[DEMO CRITICAL] T3 — Refresh (T+20)**
- `POST /api/lab/refresh?source=`: call `refreshResults`. On success, `revalidateTag('results-'+source)`. Map "too soon" responses to `RATE_LIMIT` with `retryAfterS` (parse `Retry-After` or the upstream message; default 300).
- Same-origin check: reject if the `Origin` header isn't `NEXT_PUBLIC_SITE_URL` or a localhost origin.

**[DEMO CRITICAL] T4 — Operator and Ship (T+36)**
- `src/server/operator.ts`: `signOperator()` gives `base64url(expiry).base64url(HMAC-SHA256(secret, expiry))`; `verifyOperator(cookie)` compares with `timingSafeEqual`. 4-hour expiry.
- `POST /api/lab/operator`: compare the passcode with `timingSafeEqual` (equal-length buffers via a SHA-256 of both). On success, set the cookie `gf_op` (`httpOnly; Secure; SameSite=Strict; Path=/api/lab`). In-memory rate limit of 5 tries per 10 min per IP (`x-forwarded-for`); it is fine that this resets on cold start, and the README says so.
- `POST /api/lab/ship?source=`: require a valid cookie (`NOT_OPERATOR` 401), the body zod `{decision:'variant'|'control', confirm:'SHIP'}`, and the same-origin check. Fetch the experiment first: if `ended_at` or `rollout_decision` is set → `ALREADY_COMPLETED` (409). Then `completeExperiment(envKey, id, decision==='variant' ? {rollout_decision:'variant', rollout_variant: Number(VARIANT_OPTION_ID)} : {rollout_decision:'control'})`. Return `ShipResult` with the request body and the verbatim response. `revalidateTag` results.
- Log one line per ship to stdout: `[ship] source=sim decision=variant status=200 ms=412` (no keys).

**[POLISH] T5** `GET /api/lab/exposures?source=` as a separate light endpoint polled every 30 s by the "So far" section, if the results refresh cadence feels dead.

## Contracts
Implements 01 §9 exactly, including `LabResults.exposures`.

## Tests
- `tests/api/*.spec.ts` (written by E, using Playwright's `request` fixture) against `next start` with dev env vars: config shape, results envelope (fixture or real), refresh rate-limit mapping, operator wrong/right passcode, ship without the cookie → 401, ship with the cookie in **development env only**.
- `npm run build` clean; no admin key in the client bundle: `grep -r "Api-Key" .next/static` returns nothing.

## Acceptance
- [ ] Every route returns the contract envelope with zod-validated output.
- [ ] Admin key and env keys never appear in client JS, responses or logs.
- [ ] The Ship path works end to end against the **simulation** env, and a repeat ship returns 409.
- [ ] Wrong passcode ×6 gives 429.

## Handoff
Post the curl examples in `README.md` §API (redacted). Update PROGRESS.md with verified routes and real response samples saved to `docs/proof/api/`.

## Paste-Ready Prompt
```
You are Agent C (API route handlers) for GATEFALL, worktree branch agent/c-api. Read
01_SHARED_CONTRACTS.md §7-§11, 04_AGENT_BACKEND.md and 05_AGENT_SPONSOR_FLAGSMITH.md. Load the
security-and-hardening skill before T4. Edit ONLY app/api/**, src/server/**, .env.example (add-only),
vercel.json. Implement T1-T4 in order using D's src/flagsmith/admin.ts (stub it with identical
signatures until merged). Never expose FLAGSMITH_ADMIN_API_KEY or env keys; redact paths. Verify each
route with curl against `npm run dev` using development/simulation env vars, save redacted real
responses to docs/proof/api/, confirm `grep -r "Api-Key" .next/static` is empty after build, update
PROGRESS.md and commit with the repo attribution lines.
```
