# Skill demo run: `flagsmith-experiment-rollout` (Track 04)

**When:** Fri Nov 27 2026, 20:49–20:58 UTC. **Where:** Flagsmith project 56445, environment **development** (120742).
**Objects:** all throwaway: feature `skill_demo_cta` (307773; control `learn_more`, variant key `try_free` = option 38393), metric 1565 (`skill_demo_signup`, occurrence), experiment **1504**.
**Not touched:** experiments 545 (prod), 544 (sim) and 698 (dev) are still `running`, and `end_screen` is unchanged. These were checked after the run, and `XP_PROTECTED=545,544,698` was set for the whole demo.
**Traffic:** **SIMULATED** with [`demo-traffic.mjs`](demo-traffic.mjs): 240 scripted identities `skilldemo_1_*`, each running `@flagsmith/nodejs` 9.3.0 `getExperimentFlag` → `$flag_exposure`, then `skill_demo_signup` with p = 0.20 (control) or 0.45 (variant). The script refuses anything except the dev key and the named experiment. [`traffic-seed1.json`](traffic-seed1.json): control 124 identities / 29 conversions, variant 116 / 48, 0 errors.

## How it was run
Each phase was a **fresh agent** with no prior context (Claude Code general-purpose subagent, model `claude-opus-5-5`). Its prompt held a user request, the path to `SKILL.md` and a one-line shell setup that exports `FLAGSMITH_API_KEY` without printing it. The agent read `SKILL.md` and worked only from it.

> **Why not `claude -p`:** the standalone `claude.exe -p --output-format json` run failed at startup with `Failed to authenticate: OAuth session expired` (0 tokens used). This machine's CLI login has expired, and the desktop app's session auth isn't passed to a child process. Once someone runs `claude login`, the same run reproduces from a folder holding `.claude/skills/flagsmith-experiment-rollout/`:
> `claude -p "<phase prompt below>" --output-format json --allowedTools "Bash(bash:*)" "Bash(flagsmith:*)" Read Skill`

| Phase | User request (verbatim, abridged) | Agent's tool calls |
|---|---|---|
| A | "…project 56445, environment development: set up and start an A/B experiment on skill_demo_cta (variant key try_free). Conversion event: skill_demo_signup… Check the split works. Changes in development are pre-approved." | Read SKILL.md → `preflight` → `metric` (dry run) → `metric --execute` → `create --execute` → `start --execute` + `exposure` → 2 reference lookups (a doc gap, since fixed) |
| *(operator)* | sent the simulated traffic (above) | — |
| B | "Experiment 1504 … has traffic now. Check the results, and if the rule says it's a winner, roll it out to everyone, verify, and give me the decision record and the rollback command." | Read SKILL.md → `results` (refresh got a 429) → `results --no-refresh` → 1 reference lookup → `complete … variant --execute` → `verify skill_demo_cta try_free` |
| C | "…skill_demo_cta … is a throwaway flag: clean it up with the skill's cleanup step. Yes, I confirm archiving skill_demo_cta project-wide." | Read SKILL.md → `cleanup` (dry run) → `XP_CONFIRM=… cleanup --execute` → 3 CLI reads to double-check the archive (the script printed `archived:null`, since fixed) |

The full redacted tool calls and outputs are in [`transcript-tools.md`](transcript-tools.md), with one CLI call per line (bytes, exit code, redacted command) in `cli-log-phase{A,B,C}.tsv`.

## Token usage (recorded)
| Phase | Harness-reported subagent tokens | API requests | Input (new + cache write) | Cache read | Output | Context added on top of the agent's base prompt* |
|---|---|---|---|---|---|---|
| A setup + start | 64,722 | 9 | 63,979 | 484,321 | 3,117 | 10,511 |
| B decide + rollout | 63,350 | 7 | 23,606 | 398,605 | 2,464 | 9,040 |
| C cleanup | 62,673 | 7 | 23,406 | 399,724 | 2,110 | 8,852 |
| **Whole job** | **190,745** | **23** | **110,991** | **1,282,650** | **7,691** | **28,403** |

\* The base prompt (system prompt, tools and task) was ~53.5k tokens before the first tool call in every phase. "Context added" = last request's context minus first request's: SKILL.md (~1.5k tokens), the `xp.sh` JSON lines, and the agent's own turns. Cache reads are that same context re-sent on each request.

**CLI output:** 76 CLI calls returned **4,905 bytes** in total (A 43 calls / 2,426 B, B 21 / 2,017 B, C 12 / 462 B), and the agents saw less, because `xp.sh` captures and condenses it. Every read uses `--jq`. The largest single read was the 196-byte results line.

## What the skill returned (redacted)
- **Preflight:** `{"env":{"id":120742,"name":"development","production":false},"flag":{"type":"multivariate","value":"learn_more","variants":[{"id":38393,"key":"try_free","weight":0}]},"open_experiments":[],"ok":true}`
- **Create / start:** experiment 1504, 50/50, 100 % rollout, primary metric 1565 `increase`; `running` from 20:50:58Z.
- **Exposure:** probes `{"try_free":9,"control":11}`, reason `TARGETING_MATCH`.
- **Results:** `{"n":{"control":124,"variant":116},"mean":{"control":0.234,"variant":0.414},"lift":0.769,"ctw":0.986,"srm":null,"verdict":"SHIP_VARIANT"}`
- **Complete:** `{"rollout_decision":"variant","rollout_variant":38393}` → `completed variant 38393`.
- **Verify:** `{"flag":{"enabled":true,"segment_overrides":0,"value":"learn_more","weights":["try_free=100"]},"eval":"try_free ×5","pass":true}`
- **Decision record:** [`decision-record-exp1504.md`](decision-record-exp1504.md), with the rollback command.

## Final flag state
- **After the rollout** (independent operator check, 20:55Z): experiment 1504 `completed`, `rollout_decision=variant`, `rollout_variant=38393`. `flag get` reads enabled, `try_free` weight 100 and 0 segment overrides. `flagsmith eval skill_demo_cta --identity final_check_1 --test` → `try_free`, reason `SPLIT; weight=100.0`, exit 0. Production `skill_demo_cta` stays disabled (`learn_more`).
  - So completing with `variant` deletes the `experiment-1504-rollout` segment override and sets the **environment default weights** to 100 % variant. The control value stays as the flag value.
- **Rollback tested** (operator, 20:56Z): the record's rollback line restored `learn_more` and weight 0, and `xp verify skill_demo_cta learn_more` returned `pass:true` for 5 identities.
- **Cleanup** (phase C): `skill_demo_cta` is archived project-wide; the active feature list is `["end_screen"]`. Metric 1565 and the completed experiment 1504 remain as history.

## Safety checks
[`guard-tests.txt`](guard-tests.txt) is read-only. It shows these refusals:
- 698, 545 and 544 are refused because they're in `XP_PROTECTED`.
- An experiment/feature mismatch is refused.
- A production `create` on a feature with an open experiment is refused.
- A production dry run prints `SENSITIVE` and the exact call.
- A production `--execute` without `XP_CONFIRM` is refused.
- `--execute` with `XP_CONFIRM` but a plan that differs from the dry run is refused.
- No key value appears in any proof file (checked with a scan of every `.env.local` value).

## Fixes made from this run (honest diff between the run and the committed skill)
- After A: `exposure` now returns `split_ok`, and SKILL.md explains `TARGETING_MATCH`. `create` no longer prints `control:null`.
- After B: a refresh refused with 429 now falls back to cached results (`refreshed:false`) instead of exiting 1, and SKILL.md explains `srm:null`. The rollback line drops the CLI's stderr ✓ lines, which print the environment key, and runs `verify` afterwards.
- After C: `cleanup` reports `archived` from the active feature list. The CLI's list has no archived field.
