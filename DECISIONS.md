# DECISIONS

Each entry gives the date (PT), the decision, why it was made, and what we gave up.

## Idea and scope
- **2026-11-23 · GATEFALL, Track 01.** Track 01 is the largest cash prize, and its rubric ("metric from real events") rewards real users. A game is the format other entrants will actually play, which makes real traffic possible. *Alternatives rejected:* "Does 3D convert?" (the product would be fake, and it's a CTA test), "Flagship Bridge" for Track 02 (it duplicates Flagsmith's own setup prompt), "Orrery" for Track 03 (dashboard risk, non-cash prize). Orrery stays as the backup if R1 (the plan blocker) hits.
- **2026-11-25 · The treatment is the near-miss replay on the end screen.** It has the largest plausible effect (a known game-design effect), it is easy to explain, and it is computed the same way for both arms; only its *display* differs. *Given up:* testing difficulty or tutorials (smaller effects, harder to explain).
- **2026-11-25 · Primary metric = `replay` occurrence.** The binary "played again at least once" is robust to outliers. Its count is secondary and `run_finished` is the guardrail.
- **2026-11-25 · Identify on the first Play, not on page load.** Story-page visitors who never play would otherwise be enrolled and dilute both arms equally, which needs a larger sample.
- **2026-11-25 · Two gates and three bins, not three gates and four bins.** Three colours stay distinguishable with patterns, and the game is learnable in 5 seconds. *Given up:* some skill depth.
- **2026-11-25 · Deterministic path simulation, no physics engine.** Near-miss timing needs exact crossing times, it uses less CPU, and it has no tunnelling bugs. *Given up:* emergent tumbling (faked with squash).

## Flagsmith
- **Three environments** (production, simulation, development). The production numbers stay pure, rehearsals happen on real Flagsmith, and Ship can be rehearsed endlessly in sim and dev.
- **Ship = `POST /experiments/{id}/complete/` with `rollout_decision`.** Found in the OpenAPI on 2026-11-25. One call ends the experiment and decides what the flag serves, which is exactly the event's "Round 04". Production is completed once, on camera, at the end.
- **The admin key lives only in route handlers.** The browser never sees it. Ship needs an operator cookie plus a typed "SHIP" (Track 2-style human approval, a good look for judges).
- **No MCP for experiment start.** Flagsmith's docs say the MCP server can't start experiments, so we use the CLI and the REST API.

## Stack
- **Next.js 16 App Router on Vercel.** Route handlers for the admin proxy and a zero-config deploy. *Alternative:* Vite plus functions (more glue).
- **R3F + drei, no post-processing.** The house style bans glow and bloom, and it keeps the frame budget.
- **Lightformer-built environment instead of an HDRI.** No download, no licence question, and an art-directable studio light.
- **Lenis driven by the GSAP ticker.** This is the documented Lenis + ScrollTrigger pattern. It is off on touch and under reduced motion (taste-skill rule).
- **Motion only for the lever spring and dialog presence.** Everything predetermined is CSS or WAAPI, so it runs off the main thread while the WebGL frame is busy (Emil, animation-performance).
- **shadcn is used only for Radix Dialog.** That gives an accessible focus trap. No shadcn visual defaults survive; everything is restyled with tokens.

## Art direction
- **taste-skill direction "One motif" (seed 1548399253).** The motif is the **Fork**, the shape of a traffic split.
- **Palette "Bottle ink, yellow"** from the dealt sheet, plus `--signal` red (game only) and 3D-only brass, enamel and glass tints.
- **Rejected the ui-ux-pro-max `--design-system` output** (blue #2563EB plus orange CTA, Outfit/Work Sans). It is the generic SaaS look our rules ban. We kept its UX rules (44px targets, 4.5:1 contrast, pin at most 2 sections, ScrollTrigger refresh after fonts load).
- **Signature move redrawn** from "Index with preview" to the scroll-camera scene (see UI_SPEC §9).
- **No curated component libraries** (magicui, 21st.dev, smoothui and others). Their backgrounds and cards are the AI-slop look. The background *is* the machine.

## Tradeoffs we accept
- The sample may stay below decisive. We report it honestly; that still meets "results you can explain".
- Desktop first. Phones can play (the touch gate buttons), but the story page is tuned for 1440 and 1280.
- No leaderboard, so no database, no PII and less to break.
