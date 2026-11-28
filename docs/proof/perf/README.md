# Agent A: performance traces (Thu Nov 26, 14:36 PT)

Real 10 s Chromium performance traces, recorded through the DevTools protocol (`Tracing.start` / `Tracing.end`).
To view one, open it in DevTools → Performance → *Load profile*. It is gzipped; DevTools loads `.json.gz` directly.

| | |
|---|---|
| Build | `next build` + `next start` (production) on `agent/a-3d` at the commit that adds this folder |
| Page | the scene harness, story view: `/dev/scene?view=story&tier=high&perf` (full-viewport canvas). `/play` and `/` are still placeholders on this branch (B's pages land at M1), so `play` = the harness in play mode |
| Engine | **stub engine** (`src/scene/_stubs.ts`, simulated), not B's engine. Lab data = `sim` fixture (simulated) |
| Browser | Microsoft Edge 158, headless (new), real GPU: ANGLE D3D11 on **Intel UHD Graphics** (integrated) |
| Viewport | 1440×900 at DPR 1.25 → canvas 1781×1125. High tier pinned (`?tier=high`, so the PerformanceMonitor cannot step down) |
| Window | between the page marks `gf-trace-start` / `gf-trace-end` (10.0–10.3 s). Load and shader compile are before it |

Scenarios
- **play**: the camera at the play pose, a run going, gates flipped A/B every 420 ms.
- **story**: real wheel events (Lenis smoothing, ScrollTrigger scrub) from the top to the bottom by 6 s, hold, then back to the top by 10 s, with the pointer moving (turntable lean). All 5 stations pass: hopper → gate → split → towers → lever → back to hopper.

## Results (3 runs each; the committed traces are run 2)

Headless frames are not vsync-capped: the compositor ticks at ~165 Hz (6.06 ms), so frame intervals are multiples
of 6.06 ms. A 12.1 ms interval means the frame took 6–12 ms; 18.2 ms means 12–18 ms.

| Scenario | mean fps (uncapped) | frame p50 / p95 / p99 / max ms | frames > 33 ms | long tasks (> 50 ms) | main thread busy | draw calls min / mean / max |
|---|---|---|---|---|---|---|
| play, run 1 | 164.5 | 6.1 / 6.2 / 6.4 / 29.5 | 0 | 0 | 25.1 % | 45 / 47.4 / 49 |
| play, run 2 | 164.8 | 6.1 / 6.2 / 6.4 / 12.2 | 0 | 0 | 24.1 % | 45 / 47.4 / 49 |
| play, run 3 | 165.0 | 6.1 / 6.2 / 6.4 / 6.6 | 0 | 0 | 22.9 % | 45 / 47.4 / 49 |
| story, run 1 | 100.9 | 12.0 / 18.2 / 18.3 / 30.2 | 0 | 0 | 37.8 % | 44 / 72.3 / 102 |
| story, run 2 | 105.8 | 11.9 / 18.0 / 18.2 / 24.3 | 0 | 0 | 31.5 % | 44 / 72.4 / 102 |
| story, run 3 | 105.0 | 12.0 / 18.0 / 18.3 / 24.3 | 0 | 0 | 30.4 % | 43 / 73.3 / 102 |

Long tasks were counted two ways (a `longtask` PerformanceObserver, and `RunTask` > 50 ms on the renderer main
thread in the trace); both are 0 in every window.

Story frame p95 by station (ms), runs 1 / 2 / 3: hopper 6.3 / 6.2 / 6.2 · gate 12.2 / 12.2 / 12.1 · split 12.2 / 12.2 / 12.2 ·
towers 18.2 / 12.3 / 12.3 · lever 18.3 / 18.2 / 18.2.

Reading it: the main thread is never the limit (no long tasks, ≤ 38 % busy). The towers and lever views are GPU-bound
on this integrated GPU at high tier (glass transmission re-renders the opaque scene). Their p95 of 12–18 ms means
roughly the slowest 5 % of frames there would miss a 60 Hz deadline. Without `?tier=high`, the PerformanceMonitor
steps such a device down to the low tier (54 draw calls, p95 3.8 ms in `docs/qa/a/perf-bench.json`).
One earlier exploratory story run (not kept) showed 26 frames over 33 ms; the three recorded runs did not repeat it.

## Draw calls by view (towers budget ≤ 120)

Merging the Lab's static parts (see the commit) took the towers view from 116–119 (idle) / ~125 (shipped) down to:

| View | high | low |
|---|---|---|
| hero (story hopper) | 49 | 35–36 |
| play | 47 | 35 |
| story towers / lever | 105 / 94 | 47 / 42 |
| lab towers / lever | 105 / 98–101 | 47 / 45 |
| lab towers, shipped (lids down) | **107** (worst case) | 48 |

Measured with `renderer.info.render.calls` per frame (it includes the shadow and transmission passes), max over 30 frames
per view, on the dev build.

## Reproduce
```
# headless Edge with a debugging port, then the production server on :3102 (needs the local app/dev/scene route)
msedge --headless=new --remote-debugging-port=9333 --user-data-dir=<tmp> --window-size=1440,900 about:blank
node docs/proof/perf/trace.mjs play  <outDir>
node docs/proof/perf/trace.mjs story <outDir>
```
The committed `.json.gz` files leave out the scheduler-level `toplevel` / mojo events, which are over half the size;
the DevTools Performance panel does not need them. The summary numbers are computed from the full event stream.
`?perf` turns on the read-only `window.__gf.scene` draw-call readout in a production build.

## M7 retint (Fri Nov 27): graphite + orange, fog, brushed steel

The 10 s traces above were **not** re-recorded. During the M7 session this machine was under heavy unrelated
CPU/GPU load (another application used ~7 of 32 cores), and repeat traces of the same build ranged from 47 % to 74 %
main-thread busy, so new numbers would not be comparable. The controlled measurement below shows no material change.

GPU-synced frame cost (`__gfR3F.bench`, best of 3 × 90 frames, dev build, 1440×900 @1.25, high tier, same GPU),
M7 vs the M1 numbers in `docs/qa/a/perf-bench.json`:

| View | M1 p50 / p95 ms | M7 p50 / p95 ms | M7 without anisotropy | M7 without fog | draw calls M1 → M7 |
|---|---|---|---|---|---|
| hero (hopper) | 3.7 / 4.4 | 3.8 / 4.7 | 3.7 / 4.7 | 3.7 / 4.5 | 56 → 43 |
| split | 5.8 / 11.4 | 5.8 / 6.4 | 5.6 / 6.2 | 5.6 / 6.4 | 52 → 39 |
| towers | 10.9 / 11.8 | 11.4 / 12.8 | 11.3 / 12.7 | 11.4 / 12.7 | 105 → 96 |

Draw calls by view after M7 (max over 30 frames): high: hero 43, play 43, story towers 96, lever 88, Lab towers 96,
Lab lever 92, **Lab shipped 98 (worst case)**; low: 33 to 45. Budget ≤ 120.

`trace.mjs` now reads `window.__gfSceneStats` (on merged main `window.__gf` is B's dev getter), and accepts a
`PRE` environment variable: an expression evaluated in the page before the trace, for A/B runs.
