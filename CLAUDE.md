@AGENTS.md

# GATEFALL — agent rules

- Read `01_SHARED_CONTRACTS.md` before any code. Edit only files your agent owns (§2 there).
- Your work order is `02`–`06_AGENT_*.md`. Status and blockers live in `PROGRESS.md` (update your row only).
- Next.js 16.4 here differs from your training data (`cacheComponents: true`). Read `node_modules/next/dist/docs/` before writing routes, caching or data fetching.
- Flagsmith 12.4.0: exposure is recorded by `getExperimentFlag()`, not by `identify()` (see contracts §6).
- Project skills live in `.claude/skills/` (taste-skill, ui-ux-pro-max, Emil's animation skills, web-interface-guidelines). Use them as each work order says.
- Never commit secrets (`.env.local`, admin keys, unredacted HAR files). Development keys only on local and preview builds.
- Mocked or simulated data must be labelled in the UI and listed in PROGRESS.md.
