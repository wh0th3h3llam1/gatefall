# PROGRESS

**Deadline:** Sun Nov 29, 06:30 PT (20:00 IST). **Submit target:** 05:00 PT.
**Last update:** Wed Nov 25, 21:50 PT (T+3.3h), by the Lead.

## RESUME HERE
1. **User:** create the Flagsmith Cloud account and an Organisation API key yourself. Paste the keys into `.env.local` in `gatefall/` and in `gatefall-wt/d-flagsmith/` (agents never type credentials).
2. **Agent D** (`gatefall-wt/d-flagsmith`): run `npm ci`, then start T1 (warehouse in 3 envs) plus T3 (warm events) **immediately**. This is risks R1/R2 and blocks the experiment start.
3. Agents A, B, C (worktrees `a-3d`, `b-front`, `c-api`): run `npm ci`, then paste the prompt at the end of each agent file. E starts at M1.
4. ✅ Public repo: https://github.com/wh0th3h3llam1/gatefall (`main` pushed Wed ~22:00 PT). Agents push their own `agent/*` branches; the Lead merges into `main` at merge points.

## Milestones
| Milestone | Target (PT) | State |
|---|---|---|
| Plan docs | Wed 21:00 | ✅ done |
| M0 Foundations | Wed 23:30 | 🟡 scaffold done and pushed to GitHub (public); Flagsmith setup pending |
| M1 Playable + experiment started | Thu 10:00 | ⏳ |
| Deploy + traffic wave 1 | Thu 12:00 | ⏳ |
| M2 Story + Lab | Thu 22:00 | ⏳ |
| M3 Ship | Fri 16:00 | ⏳ |
| M4 Freeze | Sat 14:00 | ⏳ |
| M5 Rehearsal + backup video | Sat 20:00 | ⏳ |
| M6 Final data + real ship | Sun 02:00–03:00 | ⏳ |
| Submit | Sun 05:00 | ⏳ |

## Per-agent state
| Agent | Branch | State | Last verified | Notes |
|---|---|---|---|---|
| Lead | main | scaffold committed | Wed 21:45: `next build`, `tsc`, `eslint` clean; `/`, `/play`, `/lab` render in the browser with 0 console errors | worktrees in `D:/Code/Hackathons/gatefall-wt/*` (no node_modules yet) |
| A 3D/UI | agent/a-3d | not started | — | |
| B Frontend | agent/b-front | not started | — | |
| C Backend | agent/c-api | not started | — | |
| D Flagsmith | agent/d-flagsmith | not started | — | critical path |
| E QA/Demo | agent/e-qa | not started | — | starts at M1 |

## Verified / Mocked / Failed
| Item | Status | Evidence |
|---|---|---|
| Flagsmith account + 3 envs | NOT DONE | — |
| Managed warehouse Connected (×3) | NOT DONE | — |
| Flag `end_screen` + variant key `near_miss` | NOT DONE | — |
| Metrics ×3 per env | NOT DONE | — |
| Events reach warehouse | NOT DONE | — |
| Experiment started: dev / sim / prod | NOT DONE | — |
| Results API real response captured | NOT DONE | — |
| Complete (ship) tested on sim | NOT DONE | — |
| Prod completed on camera | NOT DONE | — |
| Mocks in use | none yet. Any fixture used by UI before real data must be listed here | — |

## Facts verified so far
- Flagsmith OpenAPI (fetched 2026-11-25) has `experiments/{id}/start/`, `/results/`, `/results/refresh/`, `/exposures/`, `/pause/`, `/rollout/` (PATCH) and `/complete/` (body `rollout_decision: control|variant|disable`, `rollout_variant`).
- The OpenAPI results schema: `variants[{variant,evaluations,conversions,conversion_rate}]`, `statistics{p_value,significant,chance_to_win,lift,winner,recommendation,sample_size_warning}`. To be confirmed with a real response.
- Docs: events are batched every 10 s and dropped if still buffered on exit; the first warehouse event can take hours; results refresh at most every 5 min; a variant needs ≥ 50 identities (≥ 5 conversions for occurrence) before it is judged.
- Rules: hacking runs Nov 26 08:00 to Nov 29 20:00 IST; one track; a public repo, a README with setup and Flagsmith usage, and a demo video are required.
- `@flagsmith/flagsmith` 12.4.0 `types.d.ts`: `enableEvents` gates `trackEvent`, `trackExposureEvent`, `getExperimentFlag` and `flushEvents` (all marked experimental). **Exposure = `getExperimentFlag()`**, which fires `$flag_exposure` only when the identity is enrolled. Contracts updated to v1.1.
- `@flagsmith/nodejs` 9.3.0 `trackEvent` throws unless `enableEvents` is set or when the event name starts with `$`.
- Next 16.4.6 scaffolds with `cacheComponents: true` and `partialPrefetching: true`. The bundled docs at `node_modules/next/dist/docs/` must be read before writing routes or caching.

## Blockers
- **R1 (open):** whether Experimentation and the managed warehouse work on our Cloud plan is unverified. Owner D, check at T+3.
- **Team size unknown:** the plan assumes solo plus parallel Claude Code sessions.

## Traffic log
| Time (PT) | Identities control | Identities near_miss | Source |
|---|---|---|---|
| — | — | — | — |

## Contract changes
- v1.0 (Wed 21:00): initial. It includes `SceneState.leverProgress`, `LabResults.exposures`, and the dev-only `?as`, `?speed` and `window.__gf` hooks.
- v1.1 (Wed 21:40): exposure moves to `recordExposure()` (`getExperimentFlag`) at the first end screen. A Next 16 caching note was added for C. Tailwind uses the `@tailwindcss/turbopack` loader. `src/contracts/*.ts` and `src/flagsmith/names.ts` are written.

## Contract change requests
(agents append here)

## Setup (skills and tools for the build agents): ✅ installed Wed 21:20
Installed in `gatefall/.claude/skills/` (committed, so every worktree has them). Playwright MCP is configured in `.mcp.json` (`@playwright/mcp@0.0.85`; Claude Code asks to approve the project MCP server on first use).
- emilkowalski_skills → `emil-design-eng`, `animate`, `animation-performance`, `review-animations`, `improve-animations`
- nextlevelbuilder ui-ux-pro-max → `ui-ux-pro-max`
- vercel web-interface-guidelines → `web-interface-guidelines` (command.md as a skill)
- Leonxlnx taste-skill → `taste-skill` (already available globally as design-taste-frontend; the repo copy pins v2 with scripts)
- impeccable, landing-page-design: already installed globally
- Playwright MCP: `claude mcp add playwright -- npx @playwright/mcp@<pinned>`
- Lenis and shadcn zips: library sources for reference only. Install from npm and the shadcn registry.

## Next tasks
See RESUME HERE.
