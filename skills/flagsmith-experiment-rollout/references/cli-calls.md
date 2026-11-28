# The CLI calls behind each `xp.sh` step

`$P` = project, `$E` = environment **name**. `$K` = the environment key, which `xp.sh` resolves once with
`flagsmith -p $P env get $E --jq .api_key` and keeps in a variable (never printed). Every call carries
`--no-input`. The CLI has no experiment commands, so experiments go through `flagsmith api`, which is
curl-like and uses the CLI's own credentials.

| Step | Call | `--jq` (only what the agent needs) |
|---|---|---|
| preflight | `flagsmith auth status` | `.kind` |
| | `flagsmith feature get <f>` | `.id` |
| | `flagsmith -e $E flag get <f>` | `type`, keyed-variant count, `{enabled,value,variants[{id,key,weight}]}` |
| | `flagsmith api api/v1/environments/$K/experiments/` | ids of non-completed experiments on the feature |
| metric | `flagsmith api …/experiment-metrics/` | first id whose `definition.event` matches |
| | `flagsmith api …/experiment-metrics/ -X POST --input -` | `{metric: .id}` |
| create | `flagsmith api …/experiments/ -X POST --input -` | `{id,status}` |
| start | `flagsmith api …/experiments/<id>/start/ -X POST` | then `GET …/<id>/` → `{id,status,started_at}` |
| exposure | `flagsmith -e $E eval <f> --identity xp_probe_<n>` ×20 | `"\(.variant)\t\(.reason)"` |
| | `flagsmith api …/experiments/<id>/exposures/` | sum of `new_identities` per arm |
| results | `flagsmith api …/<id>/results/refresh/ -X POST` and `…/exposures/refresh/ -X POST` (202, empty) | none |
| | `flagsmith api …/<id>/results/` (polled every 10 s until `as_of` changes) | `.results.as_of` |
| | `flagsmith api …/<id>/results/` | `scripts/results.jq`, which applies the decision rule inside the CLI's jq |
| complete | `flagsmith -e $E flag get <f>` before and after | `{enabled,value,weights,segment_overrides}` |
| | `flagsmith api …/<id>/complete/ -X POST --input -` with `{"rollout_decision":"variant","rollout_variant":<mv option id>}` | none |
| verify | `flagsmith -e $E eval <f> --identity xp_verify_<n> --test` ×5 | `.value` (exit ≠ 0 when the flag is disabled) |
| cleanup | `flagsmith env list` (key per env, to check every env for open experiments) | `"\(.name)\t\(.api_key)"`, captured, never printed |
| | `flagsmith feature update <f> --archive --yes` | none |

Request bodies (for `create`; the rollout value type must be `string|integer|boolean`, because
`unicode` returns a 400):
```json
{"feature":307773,"name":"…","hypothesis":"…",
 "metrics":[{"metric":1234,"expected_direction":"increase"}],
 "experiment_rollout":{"enabled":true,"rollout_percentage":100,
   "feature_state_value":{"type":"string","value":"<control value>"},
   "multivariate_feature_state_values":[{"multivariate_feature_option":38393,"percentage_allocation":50}]}}
```
`expected_direction` is one of `increase|decrease|not_increase|not_decrease`.
