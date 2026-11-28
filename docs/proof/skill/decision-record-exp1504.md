# Decision: `skill_demo_cta` experiment 1504 (development)

- **When (UTC):** 2026-11-27T20:54:37Z
- **Decision:** `variant` → `try_free` (option 38393) · experiment now: `completed variant 38393`
- **Verdict at decision:** `SHIP_VARIANT`
- **Rule:** ship when chance_to_win ≥ 0.95 on the primary metric, SRM p ≥ 0.01, ≥ 50 per arm, no guardrail hurt.
- **Evidence:** `{"as_of":"2026-11-27T20:53:04.304180Z","ctw":0.986,"guardrails_hurt":[],"lift":0.769,"mean":{"control":0.234,"variant":0.414},"n":{"control":124,"variant":116},"srm":null,"verdict":"SHIP_VARIANT"}`
- **Flag before:** `{"enabled":true,"segment_overrides":1,"value":"learn_more","weights":["try_free=0"]}`
- **Flag after:** `{"enabled":true,"segment_overrides":0,"value":"learn_more","weights":["try_free=100"]}`
- **Rollback:** `flagsmith -p 56445 -e development flag update skill_demo_cta --enable --value 'learn_more' --weight try_free=0 --yes`
