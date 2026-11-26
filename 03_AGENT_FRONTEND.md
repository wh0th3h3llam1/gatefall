# 03 — Agent B: Screens, Game Engine, Wiring

## Mission
Make every screen and control work. Build the deterministic game engine, the three routes and all DOM components, and wire the game to Flagsmith (through D's client) and the 3D scene (through the stores). The near-miss computation must be exact, the two arms must differ **only** in the end-screen treatment, and the Play Again button must fire the primary metric exactly once per click.

## Read First
1. `01_SHARED_CONTRACTS.md` (all of it).
2. `UI_SPEC.md` §2 (screens and placement), §3–§5, §7 (feedback rules), §10 (copy deck: use these words).
3. Skills: taste-skill SKILL.md "House rules" and "Laws of the craft"; `references/app-screens.md` for `/lab`; vercel web-interface-guidelines (all rules); elaya landing-page-design Part B (spacing, radius and CTA rules where they don't conflict with taste-skill); impeccable `craft-floor.md` before UI edits.

## Dependencies
- D: `src/flagsmith/client.ts`, `names.ts` (stub with the contract signatures until D lands, target T+8).
- C: `/api/config` and `/api/lab/*` (code against the zod schemas in `src/contracts/api.ts`; use `tests/fixtures/*.json` from D until C lands).
- A: `<Stage/>`, `<ForkMark/>`, `SmoothScroll`, `useScrollStory`, `reveal()`.

## Owned Files
`app/layout.tsx`, `app/globals.css`, `app/page.tsx`, `app/play/page.tsx`, `app/lab/page.tsx`, `src/game/**`, `src/ui/**`, `src/state/**`

## Do Not Touch
`app/api/**`, `src/scene/**`, `src/motion/**`, `src/styles/**`, `src/flagsmith/**`, `src/server/**`, `src/contracts/**`, `tests/**`.

## Tasks

### [DEMO CRITICAL] T1 — Game engine (pure TS, no React, by T+8)
`src/game/layout.ts`: node coordinates (hopper exit, Gate A pivot, Gate B pivot, the 3 bin mouths), track polylines as arrays of `[x,y,z]`, and `MARBLE_R = 0.09`. Units are metres; the machine is about 3.2 m tall.
`src/game/engine.ts`:
- `createEngine(seed)` returns `{ start(), stop(), tick(dt), flip(gate, source), snapshot, onEnd(cb), startAttract(), replay(trace, speed) }`. A fixed timestep of 1/120 s with an accumulator; `tick` is called from `requestAnimationFrame` in `/play` (`src/game/loop.ts`), not from R3F.
- Spawn schedule: the interval eases from 1.10 s to 0.42 s over 45 s; marble speed rises 1.0→1.35×; from 30 s, a 15% chance of a double drop. Colour pick: weighted so ~60% of spawns need a gate change relative to the current gate states. The seeded PRNG is mulberry32.
- Each marble advances along its path by arc length. At a gate node it records `crossedA` or `crossedB` with the gate state **at the crossing time** and branches accordingly. It ends in a bin: `correct = (bin === color)`.
- Scoring: +10 per correct; streak multiplier ×2 at 8, ×3 at 16; a wrong bin resets the streak and sets `flash[bin] = 0.25`.
- It writes `GameSnapshot` in place (typed arrays, no allocation per tick).
- `startAttract()`: an auto-player flips gates 180–320 ms before a crossing with 82% accuracy. It loops forever without scoring.
- `replay(trace, speed)`: re-simulates from the recorded log (spawns plus flips) in the window `[fromT, toT]` at `speed`; the snapshot shows only that marble plus the gates.

`src/game/nearMiss.ts`, `computeNearMiss(marbles, flips): NearMiss | null`:
1. For each lost marble, find the gate where its path went wrong (the first gate whose crossing state ≠ the state needed for its colour).
2. **late:** the first flip of that gate to the needed state *after* the crossing; margin = flip.t − cross.t, if ≤ 500 ms.
3. **early:** a flip *away* from the needed state shortly *before* the crossing; margin = cross.t − flip.t, if ≤ 300 ms.
4. Choose the smallest margin. The caption is `Late by 0.14 s at gate B` / `Flipped 0.09 s too early at gate A` (`Intl.NumberFormat`, 2 decimals).
5. If none qualify but there were losses: `wrong_way` on the last lost marble, "Gate A was set the wrong way".
6. If there were no losses: `closest_save`, the correct marble whose flip came closest before its crossing: "Closest call: flipped 0.07 s before it arrived".
7. `trace` = [cross.t − 1.6, bin.t + 0.6].
- Unit tests in `src/game/__tests__/nearMiss.test.ts` with Node's built-in test runner (`node --test`) on hand-written logs (late, early, wrong_way, closest_save, empty). E runs them in CI.

`src/game/input.ts`: keyboard `F`/`ArrowLeft` → A, `J`/`ArrowRight` → B (ignored when focus is in an input); pointer on the gate buttons; `flip()` is debounced only against the same gate within 40 ms. **No animation delay on key actions.**

### [DEMO CRITICAL] T2 — Stores and providers (by T+8)
`src/state/sceneStore.ts` (zustand, exactly the contract shape), `src/state/labStore.ts` (`results`, `source`, `loading`, `error`, `fetchedAt`), `src/game/store.ts` (`useGameStore` holding the engine instance and its snapshot reference; `phase` in React state only on phase changes).
`app/layout.tsx`: fonts via `next/font/google` (League Spartan 700, Figtree 400/600; variables `--font-display`, `--font-text`), `<html lang="en" className="js-pending">` plus an inline script that sets `js`, `<meta name="theme-color" content="#0d2a1c">`, a skip link to `#main`, `<Providers>` (Flagsmith init through D's `initFlagsmith()`, and the bus).

### [DEMO CRITICAL] T3 — `/play` (by T+15, M1)
Flow: `idle` (an intro card and the Start button) → **on the first Start: `await ensureIdentified({device})`**, read `getEndScreen()`, then `trackRunStarted(runIndex)` → `countdown` (3·2·1, 450 ms each) → `running` (45 s) → `ended`: compute `RunResult` plus the near miss, then `trackRunFinished(score)`. **On the first end screen of the session, call `recordExposure()` exactly once, before rendering the treatment** (this enrols the player; see contracts §6). The end screen renders by variant:
- Both: score, stats, a focused **Play again** button (Enter/Space) and a "Back to the story" link.
- `near_miss`: also sets `sceneStore.replay = nearMiss` (A renders it) and shows the caption.
- **Play again** click → `trackReplay()` **once** → next run (`runIndex+1`, `trackRunStarted`). Replay is never fired by keyboard auto-repeat (`event.repeat` is ignored).
- HUD per UI_SPEC §2.2. Gate buttons are `<button aria-pressed>` with `aria-label="Gate A, currently left"`. A live region for the run result.
- `visibilitychange` hidden during `running` pauses the engine (no timer cheat); it resumes with a 3·2·1. Register `flushOnHide()`.
- When the identify fails: a quiet toast "Couldn't reach the experiment. You can still play; this run won't count." (`aria-live`).
- Dev-only debug chip (`envLabel==='development'`): identity, variant, exposed, queued events. Hidden in prod.

### [DEMO CRITICAL] T4 — `/` story page (by T+27, M2)
The sections in UI_SPEC §2.1, in order, with copy from §10. Each section root has a `data-station` (or none) and `data-ink` attribute. Pass refs to A's `useScrollStory`.
- Hero folder stack: 5 `<a>` bands linking to section anchors (`#play`→`/play`). The front band holds `.btn-fork` "Play a run".
- How it works: a native `<input type="range" min=0 max=3 step=1>` with a label, arrow keys, and output text "Stage 2 of 4: Metric". On change: `sceneStore.station = ['hopper','gate','split','lever'][v]`, and swap the clause and `data-ui` fragment (200 ms crossfade). The fragment shows **real config from `/api/config`**: flag name, values, the metric event, split 50/50, the ship call.
- The test: a `role="radiogroup"` list (Scorecard / Near miss), the disc and the live end-screen card component (the same component as `/play` in a `preview` prop mode; the near-miss preview plays a canned trace from `src/game/fixtures/demoTrace.ts`).
- So far: SWR-style fetch of `/api/lab/results?source=real` on view (IntersectionObserver), rolling figures (A's `reveal`), "As of" with `Intl.DateTimeFormat`, empty and error copy from §10.
- Machine room: a sticky 2-screen scene; text panels per held screen; sets `sceneStore.lab` from results.
- CTA sentence: on submit, store the handle in `localStorage['gf.handle']`, pass it as the `handle` trait at identify, navigate to `/play`.
- Footer per §2.1 #7.
- Attract: `sceneStore.attract = true` while the hero or How-it-works is in view.

### [DEMO CRITICAL] T5 — `/lab` (by T+40)
- The rail per UI_SPEC §2.3. Source tabs are links (`?source=real|sim`, deep-linkable). Fetch on mount, then every 60 s while visible.
- **"What this means"** sentence template (never claim beyond Flagsmith; `p` = primary metric `inference.chanceToWin`, which is P(near_miss beats control)):
  - results null or primary inference null: "Not enough players yet: {nC} and {nV}. Flagsmith judges once each version has enough players."
  - 0.05 < p < 0.95: "{leader} is ahead with a {max(p,1−p)}% chance to be better, below the 95% bar. Keep collecting." (leader = near_miss if p ≥ 0.5)
  - p ≥ 0.95: "Near miss replays {lift}% more often (95% interval {ciLow}% to {ciHigh}%), and Flagsmith gives it a {p}% chance to be better. Ready to ship."
  - p ≤ 0.05: the same, for the scorecard.
  - `srmPValue` < 0.01: add "Flagsmith flags a sample-ratio mismatch; don't act on this yet."
- Refresh button → `POST /api/lab/refresh`, with a countdown from `retryAfterS`.
- Proof drawer: Radix Dialog as a side sheet; tabs *Experiment / Results / Ship call*, `<pre>` JSON, copy button, `fetchedAt` and status.
- Ship: the operator passcode form → `POST /api/lab/operator`. `LeverControl` (Motion `useSpring` drag on y; release past 60% or flick velocity > 0.11 px/ms opens ShipDialog; plus a "Ship the winner…" button and the keyboard). `ShipDialog` per UI_SPEC §2.3 → `POST /api/lab/ship` → update the stores (`ship`, `lab.shipped`) and emit `lab:shipped`. An already-completed experiment shows the shipped state on load.
- A WebGL-less 2D table view is always present in the rail; the canvas is enhancement.

### [POLISH] T6
Sound (WebAudio clicks, off by default, toggle persisted) · share card (canvas → PNG download, `trackShare()`) · `?as=` passthrough to D's client in dev.

## Contracts
Consume: everything in 01 §3–§10. Produce: all sceneStore writes except A's three; DOM class `lab-tower-label`; `engine` API for A (`startAttract`, `replay`), `input.flip`.

## Tests
- `node --test src/game/__tests__` passes (near-miss cases, scoring, spawn determinism with a fixed seed).
- Keyboard-only run of `/play` and `/lab` (E scripts it).
- `npm run build` clean; zero console errors on all routes.

## Acceptance
- [ ] A full 45 s run plays at 60 fps; F/J/←/→ and taps work; pause on tab hide.
- [ ] Exactly one `replay` event per Play Again click (verified by E's network assertions).
- [ ] Both arms show Play Again at the same moment; only the near_miss arm sets `sceneStore.replay`.
- [ ] `/` sections match UI_SPEC placement at 1440 and 1280; headlines ≤ 2 lines at 1440, 768 and 390.
- [ ] `/lab` shows real JSON in Proof; the "What this means" text matches the template rules.
- [ ] All controls have accessible names, visible focus, ≥ 44 px targets on touch.

## Handoff
At each merge point: update PROGRESS.md (routes working, open issues, screenshots in `docs/qa/b/`). Tell E the selectors: `data-testid` on gate buttons (`gate-A`, `gate-B`), `start`, `play-again`, `endscreen`, `variant-caption`, `lab-source-real|sim`, `proof-open`, `ship-open`, `ship-confirm`.

## Paste-Ready Prompt
```
You are Agent B (screens + game engine + wiring) for GATEFALL, in worktree branch agent/b-front.
Read 01_SHARED_CONTRACTS.md, UI_SPEC.md (§2,§3,§4,§5,§7,§10) and 03_AGENT_FRONTEND.md fully. Read
taste-skill house rules + references/app-screens.md, vercel web-interface-guidelines and impeccable
craft-floor before UI edits. Edit ONLY: app/layout.tsx, app/globals.css, app/page.tsx,
app/play/page.tsx, app/lab/page.tsx, src/game/**, src/ui/**, src/state/**.
Do T1 (pure TS engine + nearMiss with node --test unit tests) and T2 first, then T3 (/play) for M1,
then T4 (/) and T5 (/lab). Stub D's flagsmith client and C's API with contract-shaped fixtures until
they land. Use copy from UI_SPEC §10 verbatim. Add the data-testid list from the Handoff section.
Verify every flow in the browser pane (keyboard and mouse), check the console and network for errors,
screenshot into docs/qa/b/, update your PROGRESS.md row, commit with the repo attribution lines.
```
