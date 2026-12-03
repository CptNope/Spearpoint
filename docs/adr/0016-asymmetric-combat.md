# ADR 0016: Asymmetric combat: AI shots roll to hit, player shots are ray casts

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Combat

## Context

Dozens of AI units fire every second. Ray casting each shot against every collider would be wasteful and would make AI accuracy hard to tune. The possessed unit has to feel like a real shooter.

## Decision

**AI and towers** roll to hit: accuracy × distance falloff × movement penalty × target-class bonus, capped at 95%. A miss draws a tracer to a scattered point. **The player** ray-casts from the crosshair against head, chest and leg spheres for infantry, one sphere per vehicle, structure cylinders, terrain and obstacles. Head shots deal 2.2×. Rockets and shells are visible projectiles for both, dealing damage and splash on arrival.

## Consequences

- **Good:** AI accuracy is one tunable number per weapon.
- **Good:** Aim skill matters when you're in control.
- **Good:** The DPS and time-to-kill tables in BALANCE.md are computed from the same formula.
- **Cost:** Player and AI damage aren't directly comparable. The 30% damage reduction and AI accuracy penalty for the possessed unit (ADR 0008) are what balance it.
- **Cost:** AI shots ignore cover between the shooter and target, beyond the line-of-sight check made when choosing a target.

## Alternatives considered

Ray cast every shot: fairer, but slower and harder to balance.

## Related

- [ADR 0008](0008-possession-model.md)
- [ADR 0009](0009-data-driven-tuning.md)
