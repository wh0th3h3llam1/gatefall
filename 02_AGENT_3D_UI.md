# 02 — Agent A: 3D World, Art Direction, Motion System

## Mission
Build the brass-and-enamel marble machine as a real R3F world that **does work**. It renders the live game from the engine snapshot, flies the story camera through five stations, fills the Lab towers from real Flagsmith counts, and drops the Ship lever. Own the tokens, the Fork motif and the whole motion layer (Lenis, ScrollTrigger, reveals). Make the screenshot people remember: the machine on the bottle-green field, two glass towers half-full of real players, and a lever.

## Read First
1. `01_SHARED_CONTRACTS.md`: types, stores, stations, ownership.
2. `UI_SPEC.md`: §3 palette, §5 motif, §6 scene, §7 motion. **This is your brief.**
3. `docs/design/taste-direction.json`: the dealt direction.
4. Skills, read before writing code: **emil-design-eng** and **animation-performance** (Emil); taste-skill `references/motion.md` §4–§10 and `references/scenes.md`; vercel web-interface-guidelines (Animation section); impeccable `reference/craft-floor.md` before any UI edit.
5. The Lenis React README (the GSAP integration section): `ReactLenis root options={{ autoRaf:false }}` plus `gsap.ticker.add`.

## Dependencies
- B's `src/game/layout.ts` (geometry numbers) and `src/game/store.ts` (`GameSnapshot`). **Until B lands them (target T+8), stub them locally in `src/scene/_stubs.ts`** with the contract shapes and delete the stubs at merge.
- B's `src/state/sceneStore.ts` (read-only for you, except `storyProgress`, `quality` and `reducedMotion`).
- No Flagsmith dependency. You receive `LabSceneData` through the store.

## Owned Files
`src/scene/**`, `src/motion/**`, `src/styles/**`, `public/poster.webp`, `public/og.png`, `public/favicon.svg`

## Do Not Touch
`app/**`, `src/ui/**`, `src/game/**`, `src/state/**`, `src/flagsmith/**`, `src/server/**`, `src/contracts/**`, `tests/**`, `package.json` (request deps from the Lead).

## Tasks
**[DEMO CRITICAL] T1 — Tokens and motif (by T+6)**
- `src/styles/tokens.css`: colour, type steps and motion tokens exactly as UI_SPEC §3, §4 and §7.
- `src/styles/motif.css`: `.btn-fork` (square, notched right edge via clip-path, `:active scale(.97)` 140ms, hover colour 180ms inside `@media (hover:hover) and (pointer:fine)`, `:focus-visible` 3px ring), `.notch-corner`, `.fork-bullet`.
- `src/styles/motion.css`: an `html.js` gated reveal base, a `prefers-reduced-motion` block, and the chapter-ink transition.
- Export a `<ForkMark size variant>` SVG component in `src/scene/ForkMark.tsx` (B places it in the DOM).

**[DEMO CRITICAL] T2 — Stage and machine grey-box (by T+12, needed for M1)**
- `Stage.tsx`: `<Canvas dpr={[1,1.75]} gl={{ antialias:true, powerPreference:'high-performance' }} camera={{ fov:32 }}>` with a transparent clear colour (the DOM ground shows through). Props: `mode`. Include `PerformanceMonitor` (writes `quality`). `frameloop` switches to `demand` when `document.hidden` or when `sceneStore.mode==='story' && canvasCovered`.
- `Machine.tsx`: hopper, chute, Gate A and Gate B (pivot groups), two-rail tracks along curves built from `layout.ts` nodes, 3 bins with patterned plates, turntable disc. Grey materials first.
- `Marbles.tsx`: one `InstancedMesh` (MAX_MARBLES). In `useFrame`, read `useGameStore.getState().snapshot` and write matrices and colours. **No React state per frame.**
- Gate animation from `snapshot.gateAnim`. Raycast click on a gate housing calls B's `input.flip(gate,'pointer')` (import from `src/game/input.ts`).
- Wrong-bin flash: tint the bin plate with `--signal` for `snapshot.flash[bin]` seconds.

**[DEMO CRITICAL] T3 — Look development (by T+24)**
- `materials.ts` and `lighting.tsx` per UI_SPEC §6 (enamel clearcoat, brass, glass tiers, Lightformer environment, ContactShadows).
- Marble pattern textures (canvas-generated 256px: solid, band, dot). Cache once.
- Bin impact squash (scale y 0.85 → 1 over 90ms).
- Tune `STATIONS` numbers (keep the keys) and the play framing. The machine must read at 1280×720 and 1440×900.

**[DEMO CRITICAL] T4 — Story camera and smooth scroll (by T+27, M2)**
- `src/motion/SmoothScroll.tsx`: `ReactLenis root` with `{ lerp:0.12, autoRaf:false }`, `gsap.ticker.add(t => lenis.raf(t*1000))`, `lenis.on('scroll', ScrollTrigger.update)`, `gsap.ticker.lagSmoothing(0)`. Disabled when `(pointer: coarse)` or reduced motion. Mounted by B in `app/layout.tsx` on `/` only.
- `scrollStory.ts`: a hook `useScrollStory(sectionRefs)` registers a ScrollTrigger per section (scrub 0.8) and writes `storyProgress` (0..1 across stations) to sceneStore. `ScrollTrigger.refresh()` after `document.fonts.ready`.
- `cameraRig.ts`: in `useFrame`, damp the camera position and target (`maath/easing.damp3`, λ 3.5) toward the interpolated stations. In play mode use the fixed framing. Reduced motion: snap to the station, plus a 200ms DOM crossfade overlay (B provides `<StationCut/>`; you just snap).
- Attract mode: when `mode==='story' && attract`, call B's `engine.startAttract()` (B implements it; you just read the snapshot).
- Pointer yaw: spring ±4° on the turntable, story mode and fine pointer only.

**[DEMO CRITICAL] T5 — Lab towers, cams, lever (by T+40)**
- `Towers.tsx`: 2 glass cylinders labelled through drei `<Html transform={false}>`, with fixed-size DOM labels styled by B's class names `lab-tower-label`. Instanced marbles stack in a hex-packed column; count = `min(n, 400)`, with `k = ceil(n/400)` players per marble. Converted = yellow. New marbles drop in (300ms `--ease-out` equivalent in JS) only when the counts increase.
- `Cams.tsx`: per variant, `LatheGeometry` (or extruded shape) of the Beta(conv+1, n−conv+1) pdf sampled at 64 points, normalised height. Brass. Static in the Lab; it rebuilds when the data changes (memoised on n/conv).
- `Lever3D.tsx`: a lever on a plinth whose angle comes from `sceneStore.leverProgress` (0..1, written by B's LeverControl). On `ship==='shipped'`, brass lids cap the towers and the winning tower's plate turns `--accent`.
- `ReplayScene.tsx` (end screen, near_miss arm): given `NearMiss.trace`, request B's `engine.replay(trace, speed=0.35)` and push the camera to the gate (600ms). Draw a yellow trail (drei `<Trail>` or a line strip) on the replayed marble. Loop ×2, then hold.

**[POLISH] T6** — the hero giant Fork SVG: slight scroll-linked rotation (≤ 4°, CSS scroll timeline inside `@supports`). The gutter marble-progress rail (SVG, transform only). Sound hooks via the bus (B plays the audio).

**[DEMO CRITICAL] T7 — Fallbacks**
- WebGL detection util `src/scene/webgl.ts` (`canUseWebGL()`). A `<StageOrPoster/>` wrapper that renders `public/poster.webp` when unsupported.
- Low tier verified visually (E captures both tiers).

## Contracts
Consume: `GameSnapshot`, `MAX_MARBLES`, `STATIONS`, `SceneState`, `LabSceneData`, `NearMiss`, bus events `gate:flip`, `marble:binned` and `lab:shipped`. Produce: `storyProgress`, `quality` and `reducedMotion` writes. Exports: `<Stage/>`, `<StageOrPoster/>`, `<ForkMark/>`, `useScrollStory`, `SmoothScroll`, `useReducedMotion`, `reveal()`.

## Tests
- `npm run build` with zero type errors.
- Your own checks in the browser pane: 60 fps on 1440×900 high tier (DevTools Performance, 10 s recording, no long tasks over 50 ms from your code), low tier at DPR 1.
- E's visual specs `tests/visual/scene.spec.ts` must pass. Provide `data-testid="stage"` on the canvas wrapper and expose `window.__gf.scene = { station, quality, drawCalls }` in development only.

## Acceptance
- [ ] Machine readable and on-brand at 1440, 1280 and 768. Marbles move from the engine; gates flip within 1 frame of input.
- [ ] Story camera passes hopper → gate → split → towers → lever with no jumps; reverse scroll works; reduced motion cuts cleanly.
- [ ] Lab towers show the exact counts from the store; cams change shape when the data changes; the lever animates with ship state.
- [ ] No bloom, no glow, no gradients, no `transition: all`; only transform and opacity animate in the DOM.
- [ ] ≤ 120 draw calls high tier, ≤ 70 low tier; textures ≤ 6 MB GPU.
- [ ] Poster fallback works with WebGL disabled.

## Handoff
Update your row in PROGRESS.md at each merge point: what works, a screenshot path in `docs/qa/a/`, known issues, and contract requests. Give B the class names used by `<Html>` labels.

## Paste-Ready Prompt
```
You are Agent A (3D world + motion) for GATEFALL, in git worktree branch agent/a-3d.
Read 01_SHARED_CONTRACTS.md, UI_SPEC.md (§3,§5,§6,§7), docs/design/taste-direction.json and
02_AGENT_3D_UI.md. Before coding, read the Emil skills emil-design-eng and animation-performance,
taste-skill references/motion.md and scenes.md, and impeccable's craft-floor. Edit ONLY:
src/scene/**, src/motion/**, src/styles/**, public/poster.webp, public/og.png, public/favicon.svg.
Execute tasks T1→T7 in order, honouring [DEMO CRITICAL] first. Stub B's layout/store in
src/scene/_stubs.ts until they land. Never animate via React state per frame; read
useGameStore.getState() inside useFrame. No bloom/glow/gradients/glass/custom cursor/preloader.
Verify each milestone in the browser pane at 1440x900 and 1280x720 (screenshots into docs/qa/a/),
check the console for errors, record a 10 s performance trace for the story scroll. Then update your
PROGRESS.md row and commit with the repo attribution lines.
```
