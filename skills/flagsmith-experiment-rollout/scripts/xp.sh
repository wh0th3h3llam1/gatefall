#!/usr/bin/env bash
# xp.sh: experiment -> rollout over the Flagsmith CLI (flagsmith >= 2.0). Every command prints one
# compact JSON line. Mutating commands are DRY RUNS unless --execute. Keys are never printed.
#
#   xp.sh -p <project> [-e <env name>] <command> [args] [--execute]
#   preflight <feature>                               auth, env, feature is multivariate, open experiments
#   metric    <event> [occurrence|count]              reuse or create an experiment metric for an event
#   create    <feature> <variant-key> <metrics> <name> <hypothesis>   metrics = "id:dir,id:dir" (first = primary)
#   start     <exp-id>
#   exposure  <feature> <exp-id> [probes=20]          eval probes (bucketing) + SDK-recorded exposures
#   results   <exp-id> [--no-refresh]                 refresh, wait, decide (results.jq)
#   complete  <exp-id> <feature> control|variant|disable   roll out + verify + decision record
#   verify    <feature> [expected-value]              flag get + eval --test over 5 identities
#   cleanup   <feature>                               archive the feature (project-wide)
#
# Env: FLAGSMITH_API_KEY (or `flagsmith login`), FLAGSMITH_PROJECT, FLAGSMITH_ENVIRONMENT (default
# development), XP_MIN_N (50), XP_WAIT (150 s), XP_PROTECTED (exp ids never mutated, comma list),
# XP_PRODUCTION_ENVS (extra env names treated as production), XP_CONFIRM (production confirm token),
# XP_OVERRIDE_REASON (ship a variant against the verdict; recorded), XP_RECORD_DIR (./flagsmith-decisions),
# XP_LOG (append "<output bytes>\t<exit>\t<redacted CLI call>" per call, for audits / token accounting).
set -euo pipefail

P="${FLAGSMITH_PROJECT:-}"; E="${FLAGSMITH_ENVIRONMENT:-development}"; EXEC=0; NOREF=0; REFRESHED=true
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
STATE="${XP_STATE_DIR:-${HOME:-/tmp}/.cache/flagsmith-xp}"
ARGS=()
while [ $# -gt 0 ]; do
  case "$1" in
    -p|--project) P="$2"; shift 2 ;;
    -e|--environment) E="$2"; shift 2 ;;
    --execute) EXEC=1; shift ;;
    --no-refresh) NOREF=1; shift ;;
    -h|--help) sed -n '2,20p' "$0"; exit 0 ;;
    *) ARGS+=("$1"); shift ;;
  esac
done
set -- "${ARGS[@]+"${ARGS[@]}"}"
die() { echo "xp: $*" >&2; exit 2; }
[ -n "$P" ] || die "set -p <project> or FLAGSMITH_PROJECT"
command -v flagsmith >/dev/null || die "flagsmith CLI not on PATH"
CMD="${1:-}"; [ -n "$CMD" ] || die "no command (see --help)"; shift

# ---- redaction: every CLI byte passes through red() -------------------------------------------
SECRETS=("${FLAGSMITH_API_KEY:-}")
red() { local s; local l; l="$(cat)"; for s in "${SECRETS[@]}"; do [ -n "$s" ] && l="${l//"$s"/***}"; done; printf '%s\n' "$l"; }
fs() {
  local o e rc=0; e="$(mktemp)"
  o="$(flagsmith -p "$P" --no-input "$@" 2>"$e")" || rc=$?
  [ -n "${XP_LOG:-}" ] && printf '%s\t%s\t%s\n' "$(printf '%s' "$o" | wc -c | tr -d ' ')" "$rc" "flagsmith -p $P $(printf '%q ' "$@" | red | cut -c1-160)" >>"$XP_LOG"
  [ -n "$o" ] && printf '%s' "$o" | red
  [ -s "$e" ] && red <"$e" >&2
  rm -f "$e"; return $rc
}
fse() { fs -e "$E" "$@"; }
api() { local p="$1"; shift; fs api "api/v1/environments/$KEY/$p" "$@"; }
qs() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g' | tr '\n\r\t' '   '; }   # JSON string body

# ---- environment: resolved by name, key kept in a variable -----------------------------------
IFS=$'\t' read -r ENV_ID ENV_NAME KEY < <(flagsmith -p "$P" --no-input env get "$E" --jq '"\(.id)\t\(.name)\t\(.api_key)"' 2>/dev/null) \
  || die "environment '$E' not found in project '$P' (check auth: flagsmith auth status)"
SECRETS+=("$KEY")
[ -n "${XP_LOG:-}" ] && printf '%s\t0\tflagsmith -p %s env get %s --jq <id,name,api_key>  (captured, not printed)\n' $(( ${#ENV_ID} + ${#ENV_NAME} + ${#KEY} + 3 )) "$P" "$E" >>"$XP_LOG"
lc() { printf '%s' "$1" | tr '[:upper:]' '[:lower:]'; }
is_prod() { case "$(lc "$ENV_NAME")" in *prod*|*live*) return 0 ;; esac; [[ ",${XP_PRODUCTION_ENVS:-}," == *",$ENV_NAME,"* ]]; }
protected() { [[ ",${XP_PROTECTED:-}," == *",$1,"* ]] && die "REFUSED: experiment $1 is in XP_PROTECTED"; return 0; }

# gate <token> <plan text>: print the exact calls; dry run unless --execute. Production (or a
# project-wide change) needs a prior dry run of the SAME plan and XP_CONFIRM=<token> from the user.
gate() {
  local token="$1" plan="$2" sensitive=0 h f
  is_prod && sensitive=1; [ "${3:-}" = "project-wide" ] && sensitive=1
  h="$(printf '%s' "$plan" | cksum | cut -d' ' -f1)"; f="$STATE/$(printf '%s' "$token" | tr '/ ' '__').plan"
  printf 'PLAN env=%s(%s)%s\n%s\n' "$ENV_NAME" "$ENV_ID" "$([ $sensitive = 1 ] && echo ' SENSITIVE: production or project-wide')" "$plan"
  if [ $EXEC = 0 ]; then
    mkdir -p "$STATE"; echo "$h" >"$f"
    echo "DRY RUN: nothing changed.$([ $sensitive = 1 ] && echo " Ask the user; on an explicit yes re-run with XP_CONFIRM='$token' --execute")"
    exit 0
  fi
  if [ $sensitive = 1 ]; then
    [ "${XP_CONFIRM:-}" = "$token" ] || die "REFUSED: needs XP_CONFIRM='$token' after the user confirms the dry run"
    [ -f "$f" ] && [ "$(cat "$f")" = "$h" ] || die "REFUSED: no matching dry run for this plan; run it without --execute first"
    rm -f "$f"
  fi
}

exp_meta() { # -> STATUS FEATURE VKEY VID METRICS
  IFS=$'\t' read -r STATUS FEATURE VKEY VID METRICS < <(api "experiments/$1/" --jq '
    (.experiment_rollout.multivariate_feature_state_values[0].multivariate_feature_option // .rollout_variant) as $o
    | ([.feature.multivariate_options[] | select(.id == $o or $o == null)][0]) as $v
    | "\(.status)\t\(.feature.name)\t\($v.key // $v.id)\t\($v.id)\t\([.metrics[] | "\(.metric):\(.expected_direction)"] | join(","))"') \
    || die "experiment $1 not found in $ENV_NAME"
}
results_json() { # $1 exp (needs exp_meta)
  local m="[" x; IFS=, read -ra xs <<<"$METRICS"
  for x in "${xs[@]}"; do m+="{\"id\":${x%%:*},\"d\":\"${x#*:}\"},"; done; m="${m%,}]"
  api "experiments/$1/results/" --jq "$(sed "s/__VARIANT__/$VKEY/g; s/__MIN_N__/${XP_MIN_N:-50}/g; s/__METRICS__/$m/; s/__REFRESHED__/$REFRESHED/" "$HERE/results.jq")"
}
open_exps() { api experiments/ --jq "[(.results // .)[] | select(.status != \"completed\" and ((.feature | if type == \"object\" then .id else . end) == $1)) | .id]"; }
flag_state() { fse flag get "$1" --jq '{enabled, value, weights: [.variants[] | "\(.key // .id)=\(.weight)"], segment_overrides}'; }

case "$CMD" in
preflight)
  F="${1:?feature}"
  AUTH="$(fs auth status --jq .kind)"
  FID="$(fs feature get "$F" --jq .id)" || die "feature '$F' not found"
  IFS=$'\t' read -r TYPE KEYED FL < <(fse flag get "$F" --jq '"\(.type)\t\([.variants[] | select(.key != null)] | length)\t\({type, enabled, value, variants: [.variants[] | {id, key, weight}]} | tojson)"')
  OPEN="$(open_exps "$FID")"; OK=true; WHY=""
  [ "$TYPE" = multivariate ] || { OK=false; WHY+="not multivariate; "; }
  [ "$KEYED" -ge 1 ] || { OK=false; WHY+="no keyed variant (add one: flagsmith feature variant add $F --value v --key v --weight 0); "; }
  [ "$OPEN" = "[]" ] || WHY+="open experiments on this feature: $OPEN; "
  printf '{"auth":"%s","env":{"id":%s,"name":"%s","production":%s},"feature_id":%s,"flag":%s,"open_experiments":%s,"ok":%s,"notes":"%s"}\n' \
    "$AUTH" "$ENV_ID" "$ENV_NAME" "$(is_prod && echo true || echo false)" "$FID" "$FL" "$OPEN" "$OK" "$(qs "$WHY")"
  ;;
metric)
  EV="${1:?event}"; AGG="${2:-occurrence}"
  ID="$(api experiment-metrics/ --jq "[(.results // .)[] | select(.definition.event == \"$EV\" and .aggregation == \"$AGG\") | .id][0] // empty")"
  [ -n "$ID" ] && { echo "{\"metric\":$ID,\"reused\":true}"; exit 0; }
  BODY="{\"name\":\"$(qs "$EV ($AGG)")\",\"description\":\"created by flagsmith-experiment-rollout\",\"aggregation\":\"$AGG\",\"direction\":\"up\",\"definition\":{\"version\":1,\"event\":\"$(qs "$EV")\"}}"
  gate "$ENV_NAME/metric/$EV" "flagsmith -p $P api api/v1/environments/\$ENV_KEY/experiment-metrics/ -X POST --input - <<<'$BODY'"
  printf '%s' "$BODY" | api experiment-metrics/ -X POST --input - --jq '{metric: .id, reused: false}'
  ;;
create)
  F="${1:?feature}"; VK="${2:?variant key}"; MS="${3:?metrics id:dir,...}"; NAME="${4:?name}"; HYP="${5:?hypothesis}"
  FID="$(fs feature get "$F" --jq .id)"
  [ "$(open_exps "$FID")" = "[]" ] || die "REFUSED: $F already has an open experiment in $ENV_NAME"
  VID="$(fse flag get "$F" --jq "[.variants[] | select(.key == \"$VK\") | .id][0] // empty")"; [ -n "$VID" ] || die "no variant with key '$VK' on $F"
  CV="$(fse flag get "$F" --jq '.value | tojson')"; CT="$(fse flag get "$F" --jq '.value | type | if . == "number" then "integer" elif . == "boolean" then "boolean" else "string" end')"
  MJ=""; IFS=, read -ra xs <<<"$MS"; for x in "${xs[@]}"; do d="${x#*:}"; [ "$d" = "$x" ] && d=increase; MJ+="{\"metric\":${x%%:*},\"expected_direction\":\"$d\"},"; done
  BODY="{\"feature\":$FID,\"name\":\"$(qs "$NAME")\",\"hypothesis\":\"$(qs "$HYP")\",\"metrics\":[${MJ%,}],\"experiment_rollout\":{\"enabled\":true,\"rollout_percentage\":100,\"feature_state_value\":{\"type\":\"$CT\",\"value\":$CV},\"multivariate_feature_state_values\":[{\"multivariate_feature_option\":$VID,\"percentage_allocation\":50}]}}"
  gate "$ENV_NAME/create/$F" "flagsmith -p $P api api/v1/environments/\$ENV_KEY/experiments/ -X POST --input - <<<'$BODY'"
  printf '%s' "$BODY" | api experiments/ -X POST --input - --jq "{id, status, split: \"50/50\", control: $CV, variant: \"$VK\"}"
  ;;
start)
  X="${1:?exp id}"; protected "$X"; exp_meta "$X"
  [ "$STATUS" = created ] || die "REFUSED: experiment $X is '$STATUS', not 'created'"
  gate "$ENV_NAME/start/$X" "flagsmith -p $P api api/v1/environments/\$ENV_KEY/experiments/$X/start/ -X POST   # feature $FEATURE"
  api "experiments/$X/start/" -X POST >/dev/null
  api "experiments/$X/" --jq '{id, status, started_at}'
  ;;
exposure)
  F="${1:?feature}"; X="${2:?exp id}"; N="${3:-20}"; declare -A C=(); R=""
  for i in $(seq 1 "$N"); do
    IFS=$'\t' read -r v why < <(fse eval "$F" --identity "xp_probe_$i" --jq '"\(.variant)\t\(.reason)"')
    C[$v]=$(( ${C[$v]:-0} + 1 )); R="${why%%;*}"
  done
  B=""; for k in "${!C[@]}"; do B+="\"$k\":${C[$k]},"; done
  REC="$(api "experiments/$X/exposures/" --jq '(.exposures.payload.timeseries.points // []) | map(.new_identities) | reduce .[] as $p ({}; reduce ($p | keys[]) as $k (.; .[$k] += $p[$k]))')"
  OK=false; [ "${#C[@]}" -ge 2 ] && [ -n "${C[control]:-}" ] && OK=true   # both arms seen
  printf '{"probes":{%s},"split_ok":%s,"reason":"%s","recorded":%s}\n' "${B%,}" "$OK" "$R" "$REC"
  ;;
results)
  X="${1:?exp id}"; exp_meta "$X"; [ $NOREF = 1 ] && REFRESHED=false
  if [ $NOREF = 0 ]; then
    BEFORE="$(api "experiments/$X/results/" --jq '.results.as_of // ""')"
    # a refresh within ~5 min of the last one is refused (429): fall back to the cached results
    api "experiments/$X/results/refresh/" -X POST >/dev/null 2>&1 || REFRESHED=false
    api "experiments/$X/exposures/refresh/" -X POST >/dev/null 2>&1 || true
    [ "$REFRESHED" = false ] || for _ in $(seq 1 $(( ${XP_WAIT:-150} / 10 ))); do
      sleep 10; [ "$(api "experiments/$X/results/" --jq '.results.as_of // ""')" != "$BEFORE" ] && break
    done
  fi
  results_json "$X"
  ;;
complete)
  X="${1:?exp id}"; F="${2:?feature (must match the experiment)}"; D="${3:?control|variant|disable}"
  protected "$X"; exp_meta "$X"; REFRESHED=false
  [ "$FEATURE" = "$F" ] || die "REFUSED: experiment $X is on '$FEATURE', not '$F'"
  [ "$STATUS" = running ] || die "REFUSED: experiment $X is '$STATUS', not 'running'"
  RES="$(results_json "$X")"; VERDICT="$(printf '%s' "$RES" | sed -n 's/.*"verdict":"\([A-Z_]*\)".*/\1/p')"
  case "$D" in
    variant) [ "$VERDICT" = SHIP_VARIANT ] || [ -n "${XP_OVERRIDE_REASON:-}" ] || die "REFUSED: verdict is $VERDICT, not SHIP_VARIANT (set XP_OVERRIDE_REASON only if the user insists)"
             BODY="{\"rollout_decision\":\"variant\",\"rollout_variant\":$VID}" ;;
    control|disable) BODY="{\"rollout_decision\":\"$D\"}" ;;
    *) die "decision must be control, variant or disable" ;;
  esac
  BEFORE="$(flag_state "$F")"
  gate "$ENV_NAME/complete/$X" "flagsmith -p $P api api/v1/environments/\$ENV_KEY/experiments/$X/complete/ -X POST --input - <<<'$BODY'   # $F, verdict $VERDICT"
  printf '%s' "$BODY" | api "experiments/$X/complete/" -X POST --input - >/dev/null
  AFTER="$(flag_state "$F")"; ST="$(api "experiments/$X/" --jq '"\(.status) \(.rollout_decision) \(.rollout_variant)"')"
  # rollback = restore the environment default captured before the rollout
  BV="$(printf '%s' "$BEFORE" | sed -n 's/.*"value":"\([^"]*\)".*/\1/p')"; BE="$(printf '%s' "$BEFORE" | grep -q '"enabled":true' && echo enable || echo disable)"
  BW="$(printf '%s' "$BEFORE" | sed -n 's/.*"weights":\[\([^]]*\)\].*/\1/p' | tr -d '"' | sed 's/,/ --weight /g')"
  # stderr dropped on purpose: the CLI's success lines include the environment key
  RB="flagsmith -p $P -e $ENV_NAME --no-input flag update $F --$BE --value '$BV'${BW:+ --weight $BW} --yes --jq '{enabled,value}' 2>/dev/null && bash $HERE/xp.sh -p $P -e $ENV_NAME verify $F '$BV'"
  DIR="${XP_RECORD_DIR:-./flagsmith-decisions}"; mkdir -p "$DIR"; REC="$DIR/$ENV_NAME-$F-exp$X.md"
  cat >"$REC" <<MD
# Decision: \`$F\` experiment $X ($ENV_NAME)

- **When (UTC):** $(date -u +%Y-%m-%dT%H:%M:%SZ)
- **Decision:** \`$D\`$([ "$D" = variant ] && echo " → \`$VKEY\` (option $VID)") · experiment now: \`$ST\`
- **Verdict at decision:** \`$VERDICT\`${XP_OVERRIDE_REASON:+ · **override:** $XP_OVERRIDE_REASON}
- **Rule:** ship when chance_to_win ≥ 0.95 on the primary metric, SRM p ≥ 0.01, ≥ ${XP_MIN_N:-50} per arm, no guardrail hurt.
- **Evidence:** \`$RES\`
- **Flag before:** \`$BEFORE\`
- **Flag after:** \`$AFTER\`
- **Rollback:** \`$RB\`
MD
  printf '{"completed":"%s","before":%s,"after":%s,"record":"%s","rollback":"%s"}\n' "$ST" "$BEFORE" "$AFTER" "$REC" "$(qs "$RB")"
  ;;
verify)
  F="${1:?feature}"; WANT="${2:-}"; OUT=""; FAIL=0
  for i in 1 2 3 4 5; do
    v="$(fse eval "$F" --identity "xp_verify_$i" --test --jq .value 2>/dev/null)" || { FAIL=1; v="<disabled>"; }
    OUT+="$v,"; [ -n "$WANT" ] && [ "$v" != "$WANT" ] && FAIL=1
  done
  printf '{"flag":%s,"eval":"%s","pass":%s}\n' "$(flag_state "$F")" "${OUT%,}" "$([ $FAIL = 0 ] && echo true || echo false)"
  [ $FAIL = 0 ]
  ;;
cleanup)
  F="${1:?feature}"; FID="$(fs feature get "$F" --jq .id)"
  while IFS=$'\t' read -r en k; do
    SECRETS+=("$k"); o="$(KEY="$k" open_exps "$FID")"; [ "$o" = "[]" ] || die "REFUSED: $F has open experiments $o in $en"
  done < <(flagsmith -p "$P" --no-input env list --jq '.[] | "\(.name)\t\(.api_key)"')
  gate "project/archive/$F" "flagsmith -p $P feature update $F --archive --yes   # project-wide: every environment" project-wide
  fs --yes feature update "$F" --archive >/dev/null
  fs feature list --jq "{feature: \"$F\", archived: ([.[] | select(.name == \"$F\")] | length == 0)}"   # gone from the active list
  ;;
*) die "unknown command '$CMD' (see --help)" ;;
esac
