# Troubleshooting and API shapes

## Results shape (real API; it differs from the OpenAPI)
`GET experiments/{id}/results/` → `{"results": null}` until the first compute, then:
```
{results:{as_of, is_final, payload:{srm_p_value, metrics:[{metric_id,
  variants:{control:{n,sum,sum_squares}, <variant-key>:{…}},
  inference:{<variant-key>:{lift, ci_low, ci_high, chance_to_win} | null}}]}}}
```
- The variant arm is named by the **mv option key**, which is why preflight insists on a keyed variant.
- `lift` is relative: `mean_v / mean_c - 1`. `chance_to_win` is P(variant beats control); `results.jq` flips it for `decrease` metrics.
- There is no winner field. `results.jq` derives `verdict`.
- `inference` is `null` while an arm is too small. Flagsmith needs about 50 identities per arm.
- Both refresh endpoints return **202** with an empty body. The recompute lands in under 60 s; `xp results` polls `as_of`.

## Common failures
| Symptom | Cause / fix |
|---|---|
| `environment 'x' not found` | wrong name or project; run `flagsmith -p <p> env list --jq '[.[].name]'` |
| `pass --yes to confirm …` | CLI mutations prompt; `xp.sh` adds `--yes` only on `--execute` paths |
| `feature variant update --key` → 500 | an API-side error; delete the variant and `variant add --key` it again |
| eval `reason` is `TARGETING_MATCH`, not `SPLIT` | normal: a running experiment is a segment override named `experiment-<id>-rollout` |
| `probes` has only `control` | the experiment isn't running in this env, or the flag is disabled here (`flagsmith -e <env> flag enable <f>`) |
| `recorded:{}` after traffic | exposure only comes from SDK `getExperimentFlag()`; run `xp results` (it refreshes exposures too) |
| refresh → 429 | a refresh was requested in the last ~5 min; `xp results` reports `refreshed:false` and uses the cache |
| `srm:null` | Flagsmith didn't compute SRM (seen on small dev experiments); the rule then skips the SRM check. Check `n` balance yourself |
| `KEEP_COLLECTING` with large n | not decisive yet; don't ship. Report ctw and wait |
| `REFUSED: no matching dry run` | the plan changed since the dry run, or you skipped it; dry-run again and re-confirm with the user |
