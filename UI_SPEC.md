# UI_SPEC — GATEFALL

Art direction is dealt by **taste-skill v2** (`draw.mjs`, direction `one-motif`, seed 1548399253; the full sheet is in `docs/design/taste-direction.json`). It is adapted for a 3D-first product, and every deviation is listed in §9. The house rules come from taste-skill, Emil Kowalski's design-engineering skills, Vercel Web Interface Guidelines, ui-ux-pro-max UX rules and impeccable's craft floor.

---

## 1. The idea

> **On this page, the flag's traffic split becomes the fork that every marble, button and section passes through.**

- **Motif: the Fork.** A straight stem splits into two quarter-arcs. It is the shape of an A/B split and the shape of the machine's gates. Competitor test: another feature-flag page could draw a fork, but not a fork that is also the gate you flip in a game whose data is the experiment.
- **The live thing:** the game itself. On `/` it is the attract-mode machine plus the How-it-works slider that drives the 3D camera.
- **Mode by surface** (impeccable): `/` = Persuade, `/play` = Experience, `/lab` = Operate.

## 2. Screens and component placement

### 2.1 `/` story page (scroll), with a fixed full-viewport R3F canvas behind the sections

The canvas is `position: fixed; inset: 0; z-index: 0`. Sections sit at `z-index: 1`. Where a section has an opaque ground the canvas is hidden behind it (CSS), and the renderer pauses via `frameloop="demand"` when no transparent section is in view. Chapter grounds cut hard at section edges.

| # | Section | Ground | Composition (desktop 1440) | 3D station |
|---|---|---|---|---|
| 1 | **Hero** (blueprint "Tabbed folder stack", adapted) | `--field-ink` (bottle) with a transparent hole for the canvas | Top row 24px: wordmark `gatefall` centred, link "Live results" far right. `h1` "gatefall" in League Spartan 700 lowercase at clamp(96px,10vw,160px), centred, cap line 110px from the top. One sentence under it (20px Figtree, max 46ch, centred): "A 45-second marble machine where you are the feature flag. Every run is part of a live A/B test." The **3D machine** fills the band from 24% to 60% of the height. From 62% down is the **folder stack**: 5 flat bands, 86vw wide, offset 64px, each with a trapezoid tab (clip-path) at its own x: *Play · How it works · The test · Live results · Ship it*. The front folder is yellow and runs off the bottom edge, with the **Play a run** button top-left (32px padding). A giant flat yellow Fork shape (SVG) enters from the right edge, 120vh tall, *behind* the machine. | hopper |
| 2 | **How it works** (blueprint "Drag through the stages") | left field `--ground`, right field transparent (canvas shows) | 50/50 split, 88svh. Left: the clause at clamp(40px,4.6vw,76px), 2 lines max. Right: a `data-ui` fragment (440px) showing the real config for that stage, over the canvas. A bottom range input with 4 stops; the thumb is a 32px accent square with the Fork notch. Stops: **Flag** "One flag holds both end screens" · **Metric** "Pressing Play again is the metric" · **Split** "Half the players see the near miss" · **Ship** "The winner ships on the same flag". Dragging sets `sceneStore.station` (hopper→gate→split→lever) with a 200ms crossfade on the clause and fragment. | slider-driven |
| 3 | **The test** (blueprint "Object on a disc") | `--ground` | A flat yellow disc 64vh across, centre at 58% of the width. In front of it, the **end-screen card** of the selected variant at real size, rendered live (the near-miss card includes a small R3F view of a replay loop). Bottom-left list at clamp(28px,2.9vw,44px): heading "two end screens" (muted), then **Scorecard**, **Near miss**. The selected one is `--ink`, the other `--muted`, never faded below 4.5:1. Selecting crossfades over 300ms and changes the disc colour (control = `--surface`, variant = `--accent`). Fact at the disc's right edge, 17px: "Shown to 50% of players, decided by Flagsmith". The hypothesis sentence sits under the list at 20px. | — (opaque) |
| 4 | **So far** (blueprint "Stepped figure tiles") | `--accent` (the yellow chapter) | Tile 1, cols 1–6, 70vh tall, in `--ink`: **players enrolled** (rolling figures). Tile 2, cols 7–9, starts 14vh down: **replay rate · scorecard**. Tile 3, cols 10–12, starts 26vh down, `--mid`: **replay rate · near miss**. The heading "so far" sits in the notch above tile 2. Under it: "As of 14:32 · from Flagsmith's results API · Open the lab". Each tile has one corner cut with the Fork notch. If results are not computed: the figures show "collecting" and the enrolled count comes from exposures. | — |
| 5 | **The machine room** (Lab teaser, a scroll scene) | transparent | A sticky 2-screen scene: the camera dollies from the gate to the **towers** as you scroll, the towers fill to the live counts, then hand off to the lever. Text per held screen (≤ 25 words), left column on `--field-ink` panels. Ends with the button "Open the lab". | towers → lever |
| 6 | **Play as …** (blueprint "A sentence with a blank") | `--ground` | A two-line headline at display size: "play as [handle] / and beat the gate". `[handle]` is an inline `<input>` (one line-height tall, `--surface` fill, Fork-notch corner, `autocomplete="nickname"`, `spellCheck={false}`, max 16 chars, placeholder "your name…"). The last word "gate" is the submit `<button>` on an accent block. Under it at 16px: "Your name is stored as a Flagsmith trait. No account, no email." Submit navigates to `/play`. | — |
| 7 | **Footer** (blueprint "The mark, built large") | `--field-ink` | The wordmark GATEFALL, each letter knocked out of its own block. Block heights are 60–100% of a 34svh band, gaps 4px, like marbles stacked in bins. 56px below: link columns (Play · Lab · How it works · GitHub repo · Flagsmith Experimentation docs · Hackathon page) and a credit line "Built for Toggle Wars with Flagsmith Experimentation. Fonts: League Spartan, Figtree (OFL)." A last row: © 2026 left, a small "Play" button right. | — |

**Navigation:** a plain top bar (no glass, no pill): wordmark left, links *How it works · The test · Lab*, one action **Play**. Its ink follows the chapter (`data-ink` per section, 300ms colour transition).
**Progress:** a marble rolling down a Fork-shaped rail in the left gutter (SVG, scroll-linked transform), with a plain count "2 of 7" under it at 13px. It replaces any hairline progress bar.

### 2.2 `/play`

- Full-viewport canvas, ground `--field-ink`. The machine is centred and the camera is fixed at the `play` framing (A defines it; not a story station).
- **HUD (DOM):** top-left wordmark (link home); top-centre timer `0:45` (Figtree 600, 40px, tabular-nums); top-right score (40px) plus streak "×2" (20px). Bottom: **two large gate buttons** (min 88×88 on touch, 120×72 on desktop), placed under their gates in screen space: "Gate A" with keycap `F` / `←`, "Gate B" with `J` / `→`. Each button mirrors its gate state (an arrow glyph ↖/↗ drawn from the Fork motif). Sound toggle bottom-right [POLISH].
- **Pre-run:** the machine idles. A centred card: "Sort each marble into its colour. Flip gate A with F or ←, gate B with J or →. 45 seconds." The **Start** button (Enter). The countdown is 3·2·1 at 450ms per step, numbers in League Spartan at 20vw, opacity only.
- **End screen:** a left panel (`--ground` card, 440px, slides in from left 280ms `--ease-out`): score at display size, "28 sorted · 4 lost · best streak 11", the **Play again** button (primary, focused, Enter/Space), then "Back to the story" (link). **Both arms show Play again at the same moment.**
  - `near_miss` arm only: the right 60% shows the 3D replay of the near-miss marble at 0.35× speed, a camera push-in to the gate, the marble trail in yellow, and the caption at 28px: "Late by 0.14 s at gate B". The replay loops twice, then holds the last frame.
  - `scorecard` arm: the right side shows the machine idling (the same camera, no replay, no caption).
- Live region (`aria-live="polite"`) announces "Run over. Score 280. Play again?".

### 2.3 `/lab` (Operate mode, app-screen rules: quiet borders allowed inside `data-ui` fragments)

- **Layout:** the top bar. A left rail of 380px on `--ground`. The canvas takes the remaining width (towers and cams, station `towers`).
- **Rail, top to bottom:** source tabs **Real players** | **Simulated traffic** (`?source=` in the URL) · experiment name and status pill-free text ("Running since Thu 11:42") · the hypothesis (16px) · a variant table for the primary metric (key, players `n`, replayed `sum`, rate `mean`, tabular-nums) · **Chance near miss is better** (Flagsmith's `chance_to_win`, 40px) · lift and its 95% interval (`ci_low`…`ci_high`) · "What this means" (one generated sentence) · secondary and guardrail metric rows (small) · "As of {as_of}" · **Refresh results** button (Flagsmith returns 202; poll until `as_of` changes) · **Proof** button (opens the drawer) · **Ship** area.
- **3D:** two glass towers labelled *Scorecard* and *Near miss* (DOM labels anchored with drei `<Html>` at fixed size). Each enrolled player = 1 marble (instanced, capped at 400 per tower; above that each marble = k players, stated in the label "1 marble = 2 players"). Converted players' marbles are yellow, others are enamel white. Behind each tower is a **brass cam** whose profile is the Beta(conv+1, n−conv+1) density drawn as a lathe/extrude. They rotate slowly in story mode only; in the Lab they are static and turn only when the data changes.
- **Ship area:** the lever (3D in the canvas and a DOM control beside it). Visitors see "Shipping is done by the presenter" with the lever locked. The operator unlocks with a passcode field (`type="password"`, `autocomplete="current-password"`). Drag the lever down or press "Ship the winner…", then the **ShipDialog** (centred modal, scale 0.96→1 + opacity, 220ms) shows: the decision (radio: Near miss | Scorecard, preselected to Flagsmith's winner or none), the exact request (`POST /api/v1/environments/***/experiments/42/complete/` + JSON body), and a text field "Type SHIP to confirm". The button "Ship near miss" is enabled only when the field equals SHIP.
- **States:** shipping (the lever travels, the button shows "Shipping…") → shipped (towers cap with brass lids, the badge "Shipped: near_miss at 03:04", the Proof drawer shows the response) → error (an inline message with the upstream status and next step).
- **Proof drawer:** a right sheet, 520px, `overscroll-behavior: contain`. Tabs: *Experiment* · *Results* · *Ship call*. Each has the request line, status, duration and fetchedAt, plus pretty-printed raw JSON in `<pre>` (monospace is allowed in real code blocks). A copy button.

## 3. Palette (taste-skill dealt "Bottle ink, yellow", extended with one real pair)

```css
:root {
  --ground:      #f7f7f7;  /* enamel white: page ground */
  --surface:     #ebebeb;  /* one tone step: inputs, rail panels */
  --ink:         #0d2a1c;  /* bottle green-black: all text on light */
  --muted:       #5f6b64;  /* secondary text (5.6:1 on ground) */
  --accent:      #f6e016;  /* signal yellow: the action, the near_miss arm, converted marbles */
  --accent-ink:  #0d2a1c;  /* text on yellow (13:1) */
  --field-ink:   #0d2a1c;  /* dark chapters: hero, /play, footer */
  --on-field:    #f7f7f7;
  --mid:         #2f5d47;  /* the third stat tile; text on it = --on-field (7:1) */
  --signal:      #e5482d;  /* game only: red marbles/bin + error text on light (4.6:1 on ground) */
  /* 3D material colours (never UI fills) */
  --brass:       #b08d57;
  --enamel:      #f2f0ea;
  --glass-tint:  #dfe9e3;
}
```
- **The pair:** control `scorecard` = enamel white (charts: `--ink` outline, `--surface` fill). Variant `near_miss` = `--accent` fill with an `--ink` outline. Colour never carries meaning alone: every series has a text label.
- **Game marbles:** yellow (solid), white (with an ink equator band), red (with a white dot). The pattern plus luminance difference makes them distinguishable for red/green colour blindness. Bins carry the same pattern on their front plate.
- **Rejected:** the ui-ux-pro-max default design system for this query (trust blue #2563EB + orange). It is generic SaaS (see DECISIONS.md).

## 4. Type

- **Display:** League Spartan 700, tracking −0.04em, leading 0.88, lowercase headlines.
- **Text:** Figtree 400/600, leading 1.5, body 17–19px (`--step-body`). Numbers use `font-variant-numeric: tabular-nums` everywhere they change.
- **Steps (no sixth size):** `--step-small` 13–14px · `--step-body` 17–19px · `--step-lead` 20–26px · `--step-head` 32–64px · display clamp(96px,10vw,160px).
- Loaded with `next/font/google` (self-hosted at build, `display: swap`), preloaded.
- `text-wrap: balance` on headings. `…` not `...`. Curly quotes.

## 5. The Fork motif — geometry

SVG on a 24×24 grid (scaled everywhere): stem `M12 24 V14`, arcs `M12 14 C12 9 6 8 4 2` and `M12 14 C12 9 18 8 20 2`, stroke-width 4, round caps. It appears as a filled outline (stroke→path) at:
1. **Giant:** the hero background shape, 120vh, `--accent`, cropped by the right edge.
2. **Button:** the primary button is square-cornered (radius 0) with a V notch cut into its right edge: `clip-path: polygon(0 0,100% 0,calc(100% - 12px) 50%,100% 100%,0 100%)`. That is the only button shape on the site.
3. **Masks:** `data-ui` fragments and stat tiles get one corner cut with the same 12px notch.
4. **Bullets:** a 12px Fork glyph before list items.
5. **Gate arrows:** the HUD gate-state glyph is one branch of the Fork highlighted.
6. **Loader:** none (no preloaders). The canvas fades in 400ms once ready.

## 6. 3D scene spec (A builds; numbers come from `src/game/layout.ts`)

- **World:** a diorama on a turntable disc (r = 4.2, enamel `--surface`) floating on the bottle field. Parts: a **hopper** (lathe, enamel white, brass rim) → a chute → **Gate A** (a brass blade on a pivot, an enamel housing with a yellow cap) → left track to the **yellow bin** and right track → **Gate B** → the **white** and **red** bins. Tracks are `TubeGeometry` along `CatmullRomCurve3` rails (two rails per track, brass, radius 0.03). Bins are rounded boxes with a patterned front plate. Lab add-on (behind the machine, revealed at the `towers` station): 2 glass towers, 2 brass cams and the lever on a plinth.
- **All geometry is procedural.** No downloaded models, so there is no licence or loading risk.
- **Materials** (`src/scene/materials.ts`): enamel = `MeshPhysicalMaterial` (clearcoat 1, clearcoatRoughness 0.15, roughness 0.45); brass = `MeshStandardMaterial` (metalness 1, roughness 0.28, color --brass); glass (high tier) = `MeshPhysicalMaterial` (transmission 1, thickness 0.4, roughness 0.05, ior 1.45); glass (low tier) = opacity 0.22 plus a fresnel rim via onBeforeCompile; marbles = `MeshPhysicalMaterial` clearcoat with the per-instance colour; patterns are baked as a 256px canvas texture.
- **Lighting** (`lighting.tsx`): drei `<Environment resolution={256}>` built from `<Lightformer>` panels (a key softbox top-left, a rim strip right, a floor bounce), plus one directional key light with `castShadow` on the high tier only. Plus `ContactShadows` (opacity 0.35, blur 2.4) under the disc. No bloom, no glow, no fog.
- **Camera:** perspective, fov 32 (a near-orthographic, diorama feel). Story: `cameraRig.ts` damps position and target toward `STATIONS[station]`, interpolated by `storyProgress` between ordered stations (maath `easing.damp3`, λ ≈ 3.5). Play: fixed framing. End screen (near_miss): a push-in to the gate over 600ms `--ease-in-out`.
- **Marbles:** one `InstancedMesh` (MAX_MARBLES 64), matrices written from `GameSnapshot.pos` each frame. The engine owns the motion; the scene adds only squash on bin impact (scale y 0.85 for 90ms).
- **Gate flip:** blade rotation ±28°, 90ms to target with a 20ms overshoot-free settle (mechanical, keyboard-triggered, so short; per Emil, no long animation on keyboard actions). A clack event goes to the bus.
- **Attract mode** (story): an auto-player with 82% accuracy keeps marbles flowing, so the hero is the real machine, not a loop video.
- **Pointer** (story only, `(hover:hover) and (pointer:fine)`): the turntable yaws ±4° toward the pointer through a spring (stiffness 60, damping 14).
- **Background:** the flat bottle field plus the giant yellow Fork (DOM SVG behind the canvas) plus the turntable's contact shadow. That is all. Nothing drifts that means nothing.
- **Quality tiers:** drei `PerformanceMonitor` (onDecline → low): low = DPR 1, no shadows, opacity glass, cams at reduced segments. `dpr={[1, 1.75]}`. `frameloop="demand"` when the canvas is covered by opaque sections or the tab is hidden.
- **No WebGL:** `public/poster.webp` (captured by E from the high tier) in place of the canvas. `/play` shows "This game needs WebGL. Try Chrome, Edge, Firefox or Safari 17+." with a link to `/lab`, which still works with a 2D table.

## 7. Motion system

**Tokens** (`src/styles/tokens.css`, from taste-skill motion §4 and Emil):
```css
--ease-out: cubic-bezier(0.22, 1, 0.36, 1);
--ease-expo: cubic-bezier(0.16, 1, 0.3, 1);
--ease-in-out: cubic-bezier(0.76, 0, 0.24, 1);
--ease-exit: cubic-bezier(0.55, 0.055, 0.675, 0.19);
--t-press: 140ms; --t-hover: 180ms; --t-ui: 240ms; --t-reveal: 800ms; --t-open: 1200ms;
--stagger-line: 90ms; --stagger-item: 70ms;
```

| Layer | What | How |
|---|---|---|
| Smooth scroll | Lenis root, `lerp: 0.12`, `autoRaf: false`, driven by `gsap.ticker`; `lenis.on('scroll', ScrollTrigger.update)`. **Off** on `(pointer: coarse)` and under reduced motion. Off on `/play` and `/lab`. | `src/motion/SmoothScroll.tsx` |
| Signature scene | the story camera through 5 stations, `ScrollTrigger` scrub 0.8 on a section-indexed timeline. At most 2 pinned stages on the page (§2.1 #5 is the only pin; hero to How-it-works is unpinned). | `scrollStory.ts` + `cameraRig.ts` |
| Load sequence | ≤ 1.2 s and ≤ 4 elements: h1 line rise from a mask (800ms `--ease-expo`), sentence +90ms, folder stack rises in 4 steps of 70ms, canvas fades in when ready. The first frame already paints the h1, sentence and button. | CSS + `html.js` gate |
| Section entrances | heading → text → fragment, staggered 70–90ms, rise 16–24px with opacity, fired once at 85% viewport. Varied per section: stage clauses swap, list rows arrive row by row, stat figures **roll up** once, the footer blocks rise from their baseline in a 40ms stagger. | `reveal.ts` (WAAPI) |
| Feedback | every pressable gets `scale(0.97)` on `:active` (140ms). Hover is colour only (180ms), gated by `(hover:hover) and (pointer:fine)`. Visible `:focus-visible` ring: 3px `--ink` outline, 2px offset (on yellow: `--ink`; on field: `--accent`). | `motion.css` |
| Chapter colour | hard cuts at section edges; nav ink follows in 300ms | CSS + IntersectionObserver |
| Moving picture | the attract-mode machine itself | scene |
| Lever | drag with Motion `useSpring` (stiffness 260, damping 30). Release past 60% of travel or velocity > 0.11 px/ms opens the dialog; otherwise it springs back. Keyboard and button alternative. | `LeverControl.tsx` |
| Dialog | enter 220ms `--ease-out` (scale 0.96 + opacity, origin centre), exit 150ms | Radix Dialog + CSS |

**Banned:** `transition: all`, scale(0) entrances, ease-in on UI, bounce or elastic, custom cursor, preloaders, scroll hijacking, uniform fade-up on every block, glow, gradients, glass panels, eyebrow labels, 01/02 numbering, monospace outside `<pre>`.

**Reduced motion:** Lenis off. The camera *cuts* between stations (opacity crossfade 200ms) instead of flying. Attract mode pauses on a still frame. Reveals become opacity-only. Rolling figures show their final values. The near-miss replay becomes 3 still frames with the caption (the treatment keeps its meaning). Game motion stays because it is the essential content, but camera sway and squash are off.

## 8. Selected libraries, assets and skills (source · licence · purpose · fallback)

| Item | Source | Licence | Purpose | Fallback |
|---|---|---|---|---|
| three / R3F / drei | npm (pmndrs) | MIT | scene, instancing, Lightformer env, ContactShadows, Html, PerformanceMonitor | poster.webp |
| GSAP + ScrollTrigger | npm gsap 3.15.1 | GSAP Standard "no charge" licence | scroll scrub | static station cuts |
| Lenis | npm lenis 1.3.27 (darkroomengineering) | MIT | smooth scroll | native scroll |
| Motion | npm motion 14.12.0 | MIT | lever spring, dialog presence | CSS transitions |
| shadcn/ui (Radix Dialog only) | shadcn registry | MIT | accessible ShipDialog | — |
| Tailwind v4 | npm | MIT | utilities over tokens | — |
| League Spartan, Figtree | Google Fonts via next/font | SIL OFL 1.1 | display, text | system-ui |
| 3D models | **none, all procedural** | n/a | — | — |
| HDRI | **none, Lightformer-built** | n/a | — | — |
| Skills | taste-skill v2 (direction, inspect, critique), Emil skills (animate, review-animations, animation-performance), vercel web-interface-guidelines, ui-ux-pro-max (UX, GSAP rules), impeccable (critique/audit/polish), elaya landing-page-design (copy checks), playwright-mcp (QA) | see each repo | design and QA | — |
| Not used | magicui, 21st.dev backgrounds, smoothui, retroui, hairline | — | they would pull the page toward generic glow or card patterns; the 3D machine is the background | — |

## 9. Deviations from the dealt sheet (taste-skill report)

1. **Hero:** the dealt "Tabbed folder stack" is kept (h1, sentence, folder stack). The empty middle band becomes the live 3D machine, and the dark ground uses `--field-ink`. *Reason:* the product's core requirement is a 3D world, and the blueprint's ground was dark already.
2. **Signature motion** redrawn from "Index with preview" to the **story camera scene**. *Reason:* there is no index of works on this subject; the machine fly-through explains the product.
3. **Imagery floor:** the page's "pictures" are real interface fragments (`data-ui`) plus live 3D renders. Taste-skill's imagery rule for software: its pictures are its own interface. No stock photographs are used, and the dealt architecture photos are dropped.
4. **The second colour pair** (control white vs near_miss yellow) uses the sheet's allowance for "a real pair (two modes)".

## 10. Copy deck (final words; headlines ≤ 2 lines at every width)

- **Hero h1:** "gatefall". Sentence: "A 45-second marble machine where you are the feature flag. Every run is part of a live A/B test." Button: "Play a run". Folder tabs: "Play", "How it works", "The test", "Live results", "Ship it".
- **Stages:** "one flag holds both end screens" / "pressing play again is the metric" / "half the players see the near miss" / "the winner ships on the same flag".
- **The test:** heading "two end screens". Items "Scorecard", "Near miss". Hypothesis (from contracts §6).
- **So far:** heading "so far". Captions: "players in the test", "replayed after a scorecard", "replayed after a near miss".
- **Machine room** (held screens): "every marble here is a real player." / "yellow ones pressed play again." / "the brass cams are the odds, drawn from Flagsmith's numbers." / "when one is clearly ahead, the lever ships it."
- **CTA:** "play as [ … ] / and beat the gate". Note: "Your name is stored as a Flagsmith trait. No account, no email."
- **Lab empty:** "Collecting data. Flagsmith shows results once each version has 50 players. Right now: 31 and 29."
- **Lab error:** "Flagsmith didn't answer (status 502). Showing the result from 14:02. Try Refresh in a minute."
- **Ship locked:** "Shipping is done by the presenter."

## 11. QA issues log

(E appends: date · screen · width · issue · severity · status. The Lead triages the top 3 per round.)
- 2026-11-26 · `/` (scaffold placeholder) · all widths · QA-001: axe `link-in-text-block` (serious) ×2: the inline `/play` and `/lab` links differ from body text by colour only (yellow, no underline). Gate is 0 serious/critical. Owner B: underline inline links or give them a non-colour cue when `app/page.tsx` is built. Evidence: `npx playwright test --project=a11y` · serious · open
- 2026-11-26 · `/play` end screen · 390 (phone) · QA-002: the development-only debug chip (`data-testid="debug-chip"`) sits over the end card and covers "Back to the story" (and would take its taps). Production is unaffected (chip hidden), but it shows in dev recordings. Owner B: dock the chip away from the end card on narrow widths, or collapse it. Evidence: `GF_QA_ROUND` matrix shot `phone/play-end-near_miss.png` (run Thu 09:20 PT) · low · open
