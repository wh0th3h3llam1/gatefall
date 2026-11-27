# 01 — Shared Contracts

Every agent reads this file first. Only the **Lead** edits it. Need a change? Write it under "Contract change requests" in `PROGRESS.md`. The Lead merges it and bumps the version below.

**Contract version: 1.2 — 2026-11-25 22:05 PT** (v1.1: exposure via getExperimentFlag; v1.2: real Flagsmith results shape)

**Live Flagsmith IDs:** org 42153 (free plan) · project 56445 · envs production 120740 / simulation 120741 / development 120742 · feature `end_screen` 305051 · mv option `near_miss` 37020 · experiments dev **698** (running since Thu 09:05 PT; 543 was completed by C's Ship test), sim 544 (running), prod **545** (running since Fri 12:34 PT, live at https://gatefall.vercel.app). Keys live only in `.env.local`, and on Vercel as production env vars.

---

## 1. Stack (pinned — every version below was published at least 14 days before kickoff)

| Package | Version | Why |
|---|---|---|
| next | 16.4.6 | App Router; route handlers give us server-side Flagsmith admin calls |
| react / react-dom | 19.3.1 | R3F 9 needs React 19 |
| typescript | 5.9.x (verify with `npm view typescript@5.9 version`, pin exact) | TS 7 is too new for Next tooling |
| three / @types/three | 0.187.0 | scene engine |
| @react-three/fiber | 9.8.2 | React renderer for three |
| @react-three/drei | 10.7.9 | Environment + Lightformer, ContactShadows, PerformanceMonitor, Instances |
| gsap | 3.15.1 | ScrollTrigger scrub for the story camera (free standard licence, plugins included) |
| @gsap/react | 2.1.2 | `useGSAP` cleanup |
| lenis | 1.3.27 | smooth scroll, driven by the GSAP ticker |
| motion | 14.12.0 | springs for DOM UI (lever drag, dialog) |
| tailwindcss / @tailwindcss/turbopack | 4.3.5 | utilities (the Turbopack loader, as scaffolded by create-next-app 16.4.6); every colour and size comes from tokens |
| maath / server-only / @radix-ui/react-dialog / @axe-core/playwright | 0.10.8 / 0.0.1 / 1.3.1 / 4.14.0 | camera damping / server guard / Ship dialog / a11y scans |
| zustand | 5.1.0 | stores that the scene reads per frame without re-rendering React |
| zod | 4.6.7 | API response validation |
| @flagsmith/flagsmith | 12.4.0 | browser SDK. **12.4.0 is the minimum version that has `trackEvent`** |
| @flagsmith/nodejs | 9.3.0 | simulation script (server SDK with events) |
| @radix-ui/react-dialog (shadcn-style, restyled) | 1.3.1 | the "Ship" confirm dialog: focus trap and Escape handling |
| @playwright/test | 1.65.0 | E2E and visual QA |

No other dependency goes in without the Lead approving it in `PROGRESS.md`. **Banned:** postprocessing bloom and glow, any "background" component library (magicui, aurora or particles packs), custom cursors, preloaders.

## 2. Repo layout and DISJOINT ownership

```
gatefall/
├─ app/
│  ├─ layout.tsx               B   fonts (next/font: League Spartan 700, Figtree 400/600), <Providers/>
│  ├─ globals.css              B   imports src/styles/tokens.css + motion.css, base reset
│  ├─ page.tsx                 B   "/"      story page (sections 1-7)
│  ├─ play/page.tsx            B   "/play"  the game
│  ├─ lab/page.tsx             B   "/lab"   live results + Ship lever
│  └─ api/                     C   (all route handlers)
│     ├─ config/route.ts            GET  public config
│     ├─ lab/results/route.ts       GET  results proxy
│     ├─ lab/refresh/route.ts       POST results refresh proxy
│     ├─ lab/operator/route.ts      POST passcode → signed cookie
│     ├─ lab/ship/route.ts          POST complete experiment (operator only)
│     └─ health/route.ts            GET
├─ src/
│  ├─ contracts/               LEAD types.ts, api.ts (zod), events.ts (bus), stations.ts
│  ├─ scene/                   A    every R3F file: Stage, Machine, Track, Gate, Hopper, Bins,
│  │                                Marbles (instanced), Towers, Cams, Lever3D, materials.ts,
│  │                                lighting.tsx, cameraRig.ts, ReplayScene.tsx, quality.ts
│  ├─ motion/                  A    SmoothScroll.tsx (Lenis+GSAP), scrollStory.ts, tokens.ts,
│  │                                useReducedMotion.ts, reveal.ts
│  ├─ styles/                  A    tokens.css, motion.css, motif.css
│  ├─ game/                    B    engine.ts (pure TS sim), layout.ts (track geometry numbers
│  │                                shared with A), nearMiss.ts, scoring.ts, input.ts, store.ts
│  ├─ ui/                      B    every DOM component (Nav, Hero, Stages, Showcase, StatTiles,
│  │                                CtaSentence, Footer, Hud, EndScreen, LabPanel, ProofDrawer,
│  │                                ShipDialog, LeverControl, EnvBadge, Toast)
│  ├─ state/                   B    sceneStore.ts, labStore.ts
│  ├─ flagsmith/               D    client.ts (browser), admin.ts (server admin API wrapper),
│  │                                identity.ts, names.ts (flag/event/metric names), mapResults.ts
│  └─ server/                  C    operator.ts (HMAC cookie), cache.ts, errors.ts
├─ scripts/                    D    setup-flagsmith.md, simulate.ts, find-demo-identities.ts
├─ public/                     A    poster.webp (WebGL fallback), og.png, favicon.svg
├─ tests/                      E    e2e/*.spec.ts, visual/*.spec.ts, fixtures/
├─ playwright.config.ts        E
├─ docs/proof/                 D+E  real API responses, screenshots, HAR files (secrets redacted)
├─ docs/qa/                    E    screenshot sets, QA reports
└─ *.md                        LEAD plan docs; each agent updates only its own row in PROGRESS.md
```

**Shared-geometry rule:** `src/game/layout.ts` (B) holds the numbers: track node positions, gate positions, bin positions and marble radius. A's meshes import these numbers and never hard-code their own. So when B changes the layout, the visuals follow.

## 3. Domain types — `src/contracts/types.ts`

```ts
export type EnvLabel = 'production' | 'simulation' | 'development';
export type DataSource = 'real' | 'sim';                // real = production env, sim = simulation env
export type EndScreenVariant = 'scorecard' | 'near_miss'; // flag values; 'scorecard' is control

export type GateId = 'A' | 'B';                         // A: top junction, B: right-branch junction
export type BinId = 'yellow' | 'white' | 'red';         // A-left → yellow; A-right,B-left → white; A-right,B-right → red
export type GateState = 'left' | 'right';

export type GamePhase = 'idle' | 'countdown' | 'running' | 'ended';

export interface MarbleRec {
  id: number;
  color: BinId;
  spawnT: number;            // seconds since run start
  // filled by the engine as the marble travels:
  crossedA?: { t: number; state: GateState };
  crossedB?: { t: number; state: GateState };
  bin?: BinId;
  correct?: boolean;
}

export interface GateFlip { gate: GateId; t: number; to: GateState }

export interface NearMiss {
  kind: 'late' | 'early' | 'closest_save' | 'wrong_way';
  marbleId: number;
  gate: GateId;
  marginMs: number;          // >= 0
  caption: string;           // e.g. "Late by 0.14 s at gate B"
  trace: { fromT: number; toT: number }; // window to replay (≈2.4 s ending at the bin)
}

export interface RunResult {
  runIndex: number;          // 1 = first run in this browser
  score: number;
  correct: number;
  lost: number;
  bestStreak: number;
  durationS: 45;
  nearMiss: NearMiss | null; // computed for both arms; only near_miss arm SHOWS it
}

// Frame snapshot written by the engine, read by the scene inside useFrame (never via React state)
export interface GameSnapshot {
  t: number;
  phase: GamePhase;
  gates: Record<GateId, GateState>;
  gateAnim: Record<GateId, number>;          // 0..1 lever angle progress
  count: number;                             // active marbles
  pos: Float32Array;                         // xyz * MAX_MARBLES
  color: Uint8Array;                         // BinId index per marble
  flash: Partial<Record<BinId, number>>;     // remaining seconds of the wrong-bin flash
  score: number; streak: number; timeLeft: number;
}
export const MAX_MARBLES = 64;
```

## 4. Scene-state contract — `src/state/sceneStore.ts` (B writes it, A reads it)

```ts
export type SceneMode = 'story' | 'play' | 'endscreen' | 'lab';
export type Station = 'hopper' | 'gate' | 'split' | 'towers' | 'lever'; // camera stations

interface SceneState {
  mode: SceneMode;
  station: Station;            // set by the How-it-works slider, Lab focus, or the scroll story
  storyProgress: number;       // 0..1, written by ScrollTrigger (A's scrollStory.ts) — A owns the write
  attract: boolean;            // story mode: the auto-player runs the machine
  lab: LabSceneData | null;    // what the towers render
  ship: 'idle' | 'confirming' | 'shipping' | 'shipped' | 'error';
  quality: 'high' | 'low';     // A's PerformanceMonitor writes this
  reducedMotion: boolean;      // A's useReducedMotion writes this
  replay: NearMiss | null;     // end-screen replay request (near_miss arm only)
  leverProgress: number;       // 0..1 lever travel (B's LeverControl writes, A's Lever3D reads)
}

export interface LabSceneData {
  source: DataSource;
  control: { n: number; conv: number };
  variant: { n: number; conv: number };
  chanceToWin: { control: number; near_miss: number } | null;
  winner: EndScreenVariant | null;
  shipped: EndScreenVariant | null;       // after completion
}
```
**Write ownership:** A writes `storyProgress`, `quality` and `reducedMotion`. B writes everything else. Nobody else writes to the store.

**Station camera keys** (`src/contracts/stations.ts`, Lead): positions and targets are placeholders. A tunes the numbers but keeps the keys.

```ts
export const STATIONS = {
  hopper: { pos: [3.2, 4.6, 7.5], target: [0, 3.2, 0] },
  gate:   { pos: [1.6, 2.6, 4.2], target: [0, 2.2, 0] },
  split:  { pos: [-2.4, 1.8, 5.0], target: [0.6, 1.0, 0] },
  towers: { pos: [0, 2.4, 9.0],  target: [0, 1.4, -3.0] },
  lever:  { pos: [4.4, 1.6, 4.0], target: [2.2, 1.0, -2.6] },
} as const;
// Story scroll order: hopper → gate → split → towers → lever
```

## 5. In-app event bus — `src/contracts/events.ts`

```ts
type BusEvents = {
  'gate:flip':     { gate: GateId; to: GateState; t: number; source: 'key' | 'pointer' | 'auto' };
  'marble:binned': { id: number; bin: BinId; correct: boolean };
  'run:start':     { runIndex: number };
  'run:end':       RunResult;
  'endscreen:replay-click': { runIndex: number };
  'lab:shipped':   { decision: 'variant' | 'control' };
};
// tiny typed emitter: on/off/emit, no dependency
```
The scene uses the bus for one-shot effects (a lever clack, a bin flash, a tower marble drop). The game logic does not depend on it.

## 6. Flagsmith names — `src/flagsmith/names.ts` (D owns; everyone imports, nobody retypes strings)

```ts
export const FLAG_END_SCREEN = 'end_screen';           // multivariate, string
export const VALUE_CONTROL = 'scorecard';              // the flag's own value = control
export const VARIANT_KEY_NEAR_MISS = 'near_miss';      // mv option key (REQUIRED, or exposures aren't counted)
export const VALUE_NEAR_MISS = 'near_miss';            // mv option value

export const EV_RUN_STARTED = 'run_started';           // value: runIndex
export const EV_RUN_FINISHED = 'run_finished';         // value: score
export const EV_REPLAY = 'replay';                     // PRIMARY conversion — fired ONLY by the end-screen Play Again
export const EV_SHARE = 'share_card';                  // [POLISH]

export const TRAIT_HANDLE = 'handle';                  // optional nickname from the CTA sentence
export const TRAIT_DEVICE = 'device';                  // 'fine' | 'coarse'
export const IDENTITY_PREFIX = 'gf_';                  // gf_<uuid v4>, stored in localStorage 'gf.identity'
```

**Metrics (created in each environment):**
| Metric name | Event | Aggregation | Direction | Role |
|---|---|---|---|---|
| Replayed | `replay` | occurrence | up | **primary** |
| Replays per player | `replay` | count | up | secondary |
| Runs finished | `run_finished` | count | should not decrease | guardrail |

**Experiment:** "End-screen near miss". 100% rollout, 50/50 split, control = `scorecard`.
Hypothesis (paste exactly): *"If the end screen replays the marble you lost by the smallest margin, more players start another run, because a near miss reads as 'almost' rather than 'failed'. We expect the share of players who replay at least once to rise."*

**Exposure timing:** this was verified in the installed `@flagsmith/flagsmith` 12.4.0 `types.d.ts`. Exposure is **not** recorded by `identify()` or `getValue()`. It is recorded by `getExperimentFlag(featureName)`, which fires one reserved `$flag_exposure` event, and only when the identity is enrolled (`flag.experiment.inExperiment`).
1. Call `identify()` when the player presses **Play** for the first time. This loads the flags; it is not an exposure.
2. Read the variant with `getValue(FLAG_END_SCREEN, { skipAnalytics: true })` to prepare the end screen.
3. Call `recordExposure()` (= `getExperimentFlag('end_screen')`) **once, when the first end screen renders.** That is the moment the arms diverge. Only players who saw a treatment are enrolled, so neither arm is diluted.
4. `replay` events are only possible after that exposure.

## 7. Flagsmith environments

| Env | Who sends traffic | Used by | Experiment |
|---|---|---|---|
| `production` | real players only | Vercel production deployment | the real test |
| `simulation` | `scripts/simulate.ts` only, labelled SIMULATED everywhere | Lab "Simulated" tab, rehearsals, Ship rehearsal | an identical experiment |
| `development` | the team and Playwright | local dev, preview deploys | an identical experiment (may be completed and recreated freely) |

**Rule:** a team member never plays against production. Local and preview builds get the development key. Only the Vercel **production** deployment gets the production key.

## 8. Environment variables

```bash
# Browser (public)
NEXT_PUBLIC_FLAGSMITH_ENV_KEY=        # client-side env key for THIS deployment's env
NEXT_PUBLIC_GF_ENV_LABEL=development  # production | simulation | development
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Server only — never prefixed NEXT_PUBLIC, never committed
FLAGSMITH_API_URL=https://api.flagsmith.com/api/v1/
FLAGSMITH_ADMIN_API_KEY=              # Organisation API key → header "Authorization: Api-Key <key>"
FLAGSMITH_ENV_KEY_REAL=               # production env key (path segment for admin calls)
FLAGSMITH_ENV_KEY_SIM=                # simulation env key
FLAGSMITH_EXPERIMENT_ID_REAL=
FLAGSMITH_EXPERIMENT_ID_SIM=
FLAGSMITH_VARIANT_OPTION_ID_REAL=     # mv option id of near_miss in production (for rollout_variant)
FLAGSMITH_VARIANT_OPTION_ID_SIM=
FLAGSMITH_SERVER_KEY_SIM=             # "ser.…" server-side key, simulation env (simulate.ts only)
OPERATOR_PASSCODE=                    # presenter passcode for the Ship lever
OPERATOR_COOKIE_SECRET=               # 32+ random bytes, HMAC for gf_op cookie
```
`.env.example` lists every key with an empty value. `.env.local` is in `.gitignore` from the first commit.

## 9. HTTP API — `src/contracts/api.ts` (zod schemas; C implements, B consumes)

### GET `/api/config` → `PublicConfig`
```ts
{ envLabel: EnvLabel; sources: DataSource[]; operatorEnabled: boolean;
  flag: { name: 'end_screen'; control: 'scorecard'; variant: 'near_miss' };
  metrics: { primary: 'replay' }; hypothesis: string }
```

### GET `/api/lab/results?source=real|sim` → `LabResults`
```ts
{
  source: DataSource;
  fetchedAt: string;                                   // ISO, server time of upstream fetch
  upstream: { method: 'GET'; path: string; status: number; ms: number }; // path has env key REDACTED
  experiment: { id: number; name: string; hypothesis: string; status: string;
                startedAt: string | null; endedAt: string | null;
                rolloutDecision: 'control' | 'variant' | 'disable' | null };
  results: null | {                                     // v1.2: normalised from the REAL response (see below)
    asOf: string; isFinal: boolean; srmPValue: number | null;
    metrics: { metricId: number; name: string; role: 'primary' | 'secondary' | 'guardrail';
               aggregation: 'count' | 'sum' | 'mean' | 'occurrence';
               variants: { key: 'control' | 'near_miss'; n: number; sum: number; mean: number }[];
               inference: { lift: number; ciLow: number; ciHigh: number; chanceToWin: number } | null }[];
    exposuresTimeseries: { bucket: string; control: number; near_miss: number }[];
  };
  exposures?: { key: 'control' | 'near_miss'; count: number }[]; // only when results are null (from /exposures/)
  raw: { experiment: unknown; results: unknown; exposures?: unknown }; // verbatim upstream JSON for the Proof drawer
  error?: { code: 'NOT_COMPUTED' | 'UPSTREAM' | 'AUTH' | 'RATE_LIMIT' | 'CONFIG'; message: string };
}
```
Upstream calls (verified in the Flagsmith OpenAPI on 2026-11-25, **beta**, so D confirms them against real responses on day 1):
- `GET  {API}/environments/{envKey}/experiments/{id}/`
- `GET  {API}/environments/{envKey}/experiments/{id}/results/` (null until computed)
- `POST {API}/environments/{envKey}/experiments/{id}/results/refresh/`
- `GET  {API}/environments/{envKey}/experiments/{id}/exposures/`
- `POST {API}/environments/{envKey}/experiments/{id}/complete/` body `{ rollout_decision: 'control'|'variant'|'disable', rollout_variant?: <mv option id> }`

**The real shape (verified Wed 21:55 PT against live sim and dev experiments) is NOT the OpenAPI schema.** Saved in `tests/fixtures/results.sim.json`, `experiment.sim.json` and `exposures.sim.json`:
- `GET results/` → `{ results: null }` before the first computation, then `{ results: { as_of, last_error_at, refresh_requested_at, is_final, payload: { metrics: [ { metric_id, variants: { control: {n, sum, sum_squares}, near_miss: {…} }, inference: { near_miss: { lift, ci_low, ci_high, chance_to_win } | null }, conversions_timeseries } ], srm_p_value, exposures_timeseries: { points: [ { bucket, new_identities: {control, near_miss} } ], granularity } } } }`.
- `inference.near_miss` is `null` until the sample threshold. `chance_to_win` is P(near_miss beats control). `lift` is relative (0.0147 = +1.47%). `ci_low`/`ci_high` are the 95% interval on the lift.
- `GET experiments/{id}/` → `metrics: [{ metric, metric_name, aggregation, direction, expected_direction }]`, which is how `mapResults.ts` names each `metric_id` and assigns its role (`increase` on an occurrence metric → primary; `increase` count → secondary; `not_decrease` → guardrail).
- `POST results/refresh/` and `exposures/refresh/` → **202** with an empty body. In testing, recomputation finished in under 60 s.
- Flagsmith does not return a "winner" or "recommendation". The UI derives it: chance_to_win ≥ 0.95 → near_miss leads decisively; ≤ 0.05 → control does; otherwise "keep collecting".
The mapping lives **only** in `src/flagsmith/mapResults.ts`.
Caching: results are cached 60 s per source. **Next 16.4 scaffolds with `cacheComponents: true`**, which changes caching (the `"use cache"` directive, `cacheLife`, `cacheTag`). C must read `node_modules/next/dist/docs/01-app/` (the caching and route-handler guides) before choosing between `fetch(..., { next: { revalidate: 60 } })` and `"use cache"` + `cacheLife`. Pages that read `searchParams` or `useSearchParams` need a `<Suspense>` boundary.

### POST `/api/lab/refresh?source=` → `{ ok: boolean; upstreamStatus: number; retryAfterS?: number }`
Flagsmith allows a refresh every 5 minutes. A 429 or "too soon" maps to `RATE_LIMIT` with `retryAfterS`.

### POST `/api/lab/operator` body `{ passcode }` → `{ ok }` and sets an `gf_op` httpOnly, SameSite=Strict, 4-hour HMAC cookie. Returns 401 on a wrong passcode. A naive rate limit: 5 tries per IP per 10 minutes, held in memory.

### POST `/api/lab/ship?source=` body `{ decision: 'variant' | 'control'; confirm: 'SHIP' }` → `ShipResult`
```ts
{ ok: boolean;
  upstream: { method: 'POST'; path: string; status: number; requestBody: object; responseBody: unknown };
  experiment: LabResults['experiment'] | null;
  error?: { code: 'NOT_OPERATOR' | 'ALREADY_COMPLETED' | 'UPSTREAM' | 'CONFIG'; message: string } }
```
Requires the `gf_op` cookie and `confirm === 'SHIP'`. `decision: 'variant'` sends `rollout_variant = FLAGSMITH_VARIANT_OPTION_ID_<SOURCE>`.

### GET `/api/health` → `{ ok: true, envLabel, commit }`

## 10. Browser Flagsmith client — `src/flagsmith/client.ts` (D) public API

```ts
initFlagsmith(): Promise<void>               // init({ environmentID, enableEvents: true, cacheFlags: false })
ensureIdentified(traits?): Promise<EndScreenVariant> // identify(gf_<uuid>, traits) → getValue(end_screen)
getEndScreen(): EndScreenVariant             // after ensureIdentified; getValue(..., {skipAnalytics:true}); 'scorecard' if unknown
recordExposure(): { inExperiment: boolean }  // getExperimentFlag(FLAG_END_SCREEN) — call ONCE at the first end screen
trackRunStarted(runIndex), trackRunFinished(score), trackReplay(), trackShare()
flushOnHide(): () => void                    // registers visibilitychange→flushEvents; returns cleanup
getDebugState(): { identity, variant, envLabel, exposed: boolean, lastFlushAt, queued }
```
**Rules:**
- If `ensureIdentified` fails (network), the game still runs as `scorecard`, sets `exposed = false`, and **sends no events**. That way an unexposed player can never count as a conversion.
- Dev-only override: `?as=demo_control` or `?as=demo_near_miss` maps to precomputed identities found by `scripts/find-demo-identities.ts`. It works **only** when `envLabel === 'development'`.
- Dev-only `?speed=10` (B's game loop multiplies `dt`, so E can finish a 45 s run in about 5 s). It is ignored unless `envLabel === 'development'`.
- Dev-only `window.__gf = { scene: {station, quality, drawCalls}, flagsmith: getDebugState(), game: {phase, score} }`, for E's assertions. It does not exist in production builds.

## 11. Merge rules

1. Each agent works in its own git worktree and branch: `agent/a-3d`, `agent/b-front`, `agent/c-api`, `agent/d-flagsmith`, `agent/e-qa`.
2. Edit only files you own (section 2). If you need a change in someone else's file, post a request in PROGRESS.md and keep going against the contract.
3. The Lead merges into `main` at every merge point in `00_MASTER_PLAN.md` §6, in this order: D → C → B → A → E. Then `npm run build && npx playwright test --project=smoke` must pass before the next merge.
4. Contracts change only by the Lead, with a version bump plus a line in PROGRESS.md "Contract changes".
5. Never commit `.env.local`, cookies, HAR files with keys, or the admin key. D redacts env keys in `docs/proof/` (`ser.***`, `Api-Key ***`).
6. Every commit message ends with the repo's attribution lines.
