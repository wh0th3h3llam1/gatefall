# Decision filter for GET experiments/{id}/results/. xp.sh fills the __PLACEHOLDERS__.
# __VARIANT__ = the variant arm key, __METRICS__ = [{id,d}] (first = primary), __MIN_N__ = samples per arm.
def r3: if . == null then null else (. * 1000 | round) / 1000 end;
def up($d): ($d == "increase" or $d == "not_decrease");
.results as $r
| if $r == null or $r.payload == null then {state: "not_computed", verdict: "KEEP_COLLECTING"}
  else
    __METRICS__ as $ms
    | ($r.payload.srm_p_value) as $srm
    | [ $ms[] as $x
        | ($r.payload.metrics[] | select(.metric_id == $x.id)) as $m
        | ($m.variants.control // {n: 0, sum: 0}) as $c
        | ($m.variants["__VARIANT__"] // {n: 0, sum: 0}) as $v
        | ($m.inference["__VARIANT__"] // null) as $i
        | {id: $x.id, d: $x.d, c: $c, v: $v, lift: ($i.lift // null), ctw: ($i.chance_to_win // null),
           win: (if $i == null then null elif up($x.d) then $i.chance_to_win else 1 - $i.chance_to_win end)} ] as $all
    | ($all[0] // {c: {n: 0}, v: {n: 0}}) as $p
    | [ $all[1:][] | select(.win != null and .win <= 0.05) | .id ] as $hurt
    | {as_of: $r.as_of, refreshed: __REFRESHED__,
       n: {control: $p.c.n, variant: $p.v.n},
       mean: {control: (if $p.c.n > 0 then $p.c.sum / $p.c.n else null end | r3),
              variant: (if $p.v.n > 0 then $p.v.sum / $p.v.n else null end | r3)},
       lift: ($p.lift | r3), ctw: ($p.ctw | r3), srm: ($srm | r3), guardrails_hurt: $hurt,
       verdict: (
         if $srm != null and $srm < 0.01 then "STOP_SRM"
         elif ($hurt | length) > 0 then "STOP_GUARDRAIL"
         elif $p.c.n < __MIN_N__ or $p.v.n < __MIN_N__ or $p.win == null then "KEEP_COLLECTING"
         elif $p.win >= 0.95 then (if (up($p.d) and $p.lift > 0) or ((up($p.d) | not) and $p.lift < 0) then "SHIP_VARIANT" else "CHECK_DIRECTION" end)
         elif $p.win <= 0.05 then "SHIP_CONTROL"
         else "KEEP_COLLECTING" end)}
  end
