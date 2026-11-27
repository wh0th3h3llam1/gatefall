---
name: flagsmith-experiment-rollout
description: Run a Flagsmith A/B experiment end to end with the Flagsmith CLI, then roll the winner out to everyone. Use when asked to set up, start, check, decide or ship a Flagsmith experiment on a multivariate flag ("prove it works", "is the variant winning?", "roll out the winner", "stop the test"). Covers preflight, experiment + metric creation, exposure checks, results, a statistical ship rule, completion with a rollout decision, verification, a decision record with rollback, and cleanup. Production changes need a dry run and explicit user confirmation.
license: MIT
compatibility: Needs the `flagsmith` CLI v2+ on PATH, bash (Git Bash on Windows), and FLAGSMITH_API_KEY (Admin key) or `flagsmith login`. Flagsmith Cloud or self-hosted with Experiments.
---

# Flagsmith experiment → rollout

All steps go through `scripts/xp.sh` (in this skill's folder), a thin wrapper over the `flagsmith` CLI. It resolves the environment by **name**, keeps keys in variables, prints **one compact JSON line** per step, and makes every change a **dry run unless `--execute`**. Below, `xp` means `bash <skill-dir>/scripts/xp.sh -p <project> -e <env>`. To see the raw CLI calls, read `references/cli-calls.md`.

## Rules (non-negotiable)
1. **Environment:** default to a non-production one (`development` when the user names none). Say which environment you are using.
2. **Production** (name contains prod/live, or listed in `XP_PRODUCTION_ENVS`): run the step without `--execute` first, show the user the printed PLAN, and ask. Only after an explicit "yes" in chat, re-run with `XP_CONFIRM='<token it printed>' --execute`. Never set `XP_CONFIRM` on your own.
3. **Only touch experiments the user named** by id. Never pick one from a list to complete, start or change. If the user gave no id, ask. Respect `XP_PROTECTED`.
4. **Never print keys.** Don't run `flagsmith auth token`, don't echo `$FLAGSMITH_API_KEY`, don't print `.api_key`. Raw `flagsmith` mutations print the environment key in their ✓ lines on stderr, so prefer `xp`; otherwise add `--jq … 2>/dev/null`.
5. Don't ship against the verdict. If the user insists, set `XP_OVERRIDE_REASON="<their words>"`; it is written into the decision record.

## Workflow
**1. Preflight**: `xp preflight <feature>`
It needs `ok:true`: auth works, the feature is `multivariate` with a keyed variant, and there are no `open_experiments` on it. If there's no keyed variant, add one with `flagsmith feature variant add <f> --value <v> --key <v> --weight 0`. `--variants` on create and `variant update --key` don't set keys.

**2. Metric + experiment**
- `xp metric <event> [occurrence|count]` reuses or creates a metric for the conversion event and returns `{metric:id}`.
- `xp create <feature> <variant-key> "<id>:increase[,<id>:not_decrease]" "<name>" "<hypothesis>" --execute` creates the experiment: 100 % of identities, 50/50, control = the flag's current value. The first metric is primary; the others are guardrails. Write the hypothesis as "If <change>, <metric> will <direction>, because <reason>."

**3. Start + exposure**
- `xp start <exp> --execute`
- `xp exposure <feature> <exp>` evaluates 20 probe identities with `flagsmith eval`. Expect `split_ok:true`, meaning both arms appear in `probes`. The `reason` is `TARGETING_MATCH` because the experiment is applied as a segment override. `recorded` counts identities the SDK exposed. Exposure is only recorded when the app calls `getExperimentFlag()`, so `recorded` stays `{}` until real traffic arrives and a results refresh runs.

**4. Results**: `xp results <exp>`
This refreshes the results, waits up to `XP_WAIT` (150 s) for the recompute and returns only `{as_of, refreshed, n, mean, lift, ctw, srm, guardrails_hurt, verdict}`. If a refresh was already requested in the last ~5 min, the result is `refreshed:false` (cached as of `as_of`), which is fine to decide on. `srm:null` means Flagsmith didn't compute the SRM check, so mention that in the report. Add `--no-refresh` to read the cached results only.

**5. Decide**: act on `verdict`. Don't re-derive the numbers yourself.
| verdict | meaning | action |
|---|---|---|
| `SHIP_VARIANT` | chance_to_win ≥ 0.95, lift points the expected way, ≥ `XP_MIN_N` (50) per arm, SRM p ≥ 0.01 | step 6 with `variant` |
| `SHIP_CONTROL` | the variant decisively loses (win ≤ 0.05) | step 6 with `control` |
| `KEEP_COLLECTING` | not enough samples or not decisive | report n and ctw, change nothing, re-check later |
| `STOP_SRM` | sample-ratio mismatch (p < 0.01): bucketing or exposure is broken | don't ship; tell the user; `control` stops it safely |
| `STOP_GUARDRAIL` | a guardrail metric is decisively worse | don't ship the variant; `control` |
| `CHECK_DIRECTION` | ctw and lift disagree with the metric direction | stop and ask |

**6. Roll out**: `xp complete <exp> <feature> <variant|control|disable> --execute`
It refuses if the experiment isn't running, the feature doesn't match, or `variant` is requested against the verdict. It completes the experiment with `rollout_decision`, which removes the experiment's segment override and applies the decision to the environment default. Then verify with `xp verify <feature> <expected-value>`: `flag get` plus `flagsmith eval --test` for 5 identities must all return the shipped value (`pass:true`).

**7. Trail**
`complete` writes `flagsmith-decisions/<env>-<feature>-exp<id>.md` with the verdict, evidence, before/after flag state and a **rollback command**. Give the user the path and the rollback line. When the user says the experiment and flag are throwaway, `xp cleanup <feature>` archives the feature. It's project-wide, so it is treated like production: dry run, then confirm.

## Report back
Keep it short: the experiment id, the verdict with n per arm, lift and ctw, what you changed, the verify result, the record path and the rollback command. Output problems are listed in `references/troubleshooting.md`.
