# Agent A — scene QA (Thu Nov 26, 09:00–09:20 PT)

All images are WebGL canvas captures from the dev harness (`src/scene/SceneHarness.tsx`), composited on the
bottle field. DOM overlays (tower labels, harness rail) are not in the captures. Data in the Lab shots is
`tests/fixtures/results.sim.json` (simulation env) or an invented `large` preset; both are **simulated**.
Marbles come from the **stub engine** in `src/scene/_stubs.ts`, not B's engine.

How they were taken: the Browser pane was hidden (the session was not on screen), so the page got no
`requestAnimationFrame`. Frames were driven with `setTimeout` (~16 ms) + R3F `advance()`, and the canvas was
posted to a local-only receiver. Playwright could not launch Chromium on this machine (`spawn UNKNOWN`).

| File | What |
|---|---|
| `1440-hopper/gate/split.png` | stations in the controls view (canvas 1100 px wide beside the rail) |
| `story-{hopper,gate,split,towers,lever}-1440.png` | the story view at each scroll station (full-viewport canvas) |
| `1440-lab-towers-sim.png`, `1440-lab-lever.png`, `1440-lab-shipped.png` | `/lab` framing; shipped = brass lids + accent plate on the winner |
| `1440-play.png`, `1280-play.png` | `/play` framing |
| `1280-replay-gateB.png` | end screen, near_miss arm: push-in to gate B, yellow bead trail |
| `1280-play-low.png`, `1280-lab-towers-low.png` | low tier: DPR 1, no shadow map, opacity + fresnel glass |
| `perf-bench.json` | frame-cost benchmark (below) |

## Story camera (live, scripted scroll)
- Forward 0 → bottom over 9 s, then reverse over 6 s, Lenis off, ScrollTrigger scrub 0.8 driven by `gsap.ticker.tick()`:
  stations seen forward `hopper → gate → split → towers → lever`, reverse `lever → towers → split → gate → hopper`, ends at progress 0.000.
- Largest camera move in one frame: 0.53 m, on the split → towers orbit (continuous; no frame over 2.4 ms JS).
- `?motion=reduce`: the camera cuts to the nearest station; reverse scroll values correct after the fix (y 1440 → 0.525).
- Fixed in this pass: storyProgress started at 0.75 (the last section's tween won the initial write); reverse scroll left
  a stale value; a 1.6 m camera hitch from shader compile when the Lab first rose (now pre-warmed during the fade-in).

## Near-miss replay (live)
push-in settles in ≈0.6 s · marble at 0.35× passes gate B set wrong, the gate flips late · loop 2 runs · then holds at speed 0.
Stub caveat: the stub engine removes a resting marble after 1.6 s, so the held frame shows the trail without the marble.
B's engine should keep the last frame.

## Frame cost (not a DevTools trace)
GPU-synced (`gl.readPixels` after each synchronous frame), 300 frames, 1440×900 at DPR 1.25, this desktop's GPU:

| View | draw calls | p50 ms | p95 ms | > 16.7 ms |
|---|---|---|---|---|
| hero, high | 56 | 3.7 | 4.4 | 0 |
| split, high | 52 | 5.8 | 11.4 | 0 |
| towers, high | 125 at the time (now 105, 107 with the lids down: see `docs/proof/perf/`) | 10.9 | 11.8 | 2 of 200 |
| towers, low (1280×720) | 54 | 3.1 | 3.8 | 0 |

Real 10 s Performance traces (production build, real GPU) are in `docs/proof/perf/`.

## M7: graphite + signal orange (Fri Nov 27)
Headless Edge screenshots (`Page.captureScreenshot`, so DOM labels are included), 1440×900, dev build:
`m7-story-hero-1440.png` (B's real `/` page with the retinted Stage; B's chapter tabs are still the M1 green there),
`m7-gate-harness-1440.png`, `m7-lab-shipped-harness-1440.png` (sim fixture + stub engine: **simulated**),
`m7-lab-low-harness-1440.png` (low tier).
Camera checks (scripted, dev): one station change settles to 95 % in 0.71 s and 99 % in 1.0 s; a run of 7 changes at
150 ms intervals has no stall or jump (largest per-frame speed change 7.7 m/s at 62 m/s, smooth deceleration).
pinStages on a harness section: stages 0→1→2→3 forward, a jump to 42 % snaps to stage 1, storyProgress frozen
while pinned, scroll drives the camera again after release. Reduced motion: 1-frame cut plus a 200 ms crossfade.

### M7 stage sequence (STAGE_STATIONS gate → split → towers → lever)
New towers and lever poses: towers is a 3/4 view from behind-right with both labels, the cams and the lever in frame;
lever keeps both towers behind it. The Lab lift is faster (smoothTime 0.16, about 0.5 s), so the room is mostly up
~400 ms into the split → towers orbit and its labels land at ~550 ms; the camera settles by ~1 s.
`m7-split-to-towers-filmstrip.jpg`: frames at 0/120/250/400/550/750/1000/1500 ms, picked by timestamp from a
`Page.startScreencast` stream (frame-accurate). `m7-stage-towers.jpg`, `m7-stage-lever.jpg`: the settled frames
(480 px wide, screencast size). Harness with sim data: **simulated**.

### M7 fixes after the Lead's browser pass (Sat Nov 28)
On B's real `/` page (dev, 1440×900, headless Edge, high tier unless noted). Local dev has no results data, so the
towers are empty (`0 players`) here; the live site shows the real counts.
`m7-fix-hero.jpg`: hero lift (exposure 1.32, key 3.2 at the hopper station only; lighter panels and steel) and the
machine re-aimed behind and right of the headline. `m7-fix-hero-low.jpg`: the same on the low tier.
`m7-fix-split-stage.jpg`: stage 3 (towers) inside B's pin, the subject in the right 7/12 beside the text panel.
`m7-fix-ship.jpg`: stage 4 (lever), the lever and both towers with labels; the camera now holds lever until the
section has scrolled off (it used to fly back to the gate as soon as the last stage began).
