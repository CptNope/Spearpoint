# ADR 0007: Capture points become income, and victory means destroying the enemy base

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Gameplay

## Context

v0.1 used tickets that bled from capture points. Jeremy asked for "traditional RTS: defeat the other bases".

## Decision

Remove tickets. A/B/C stay as contested points that give **+2 credits/s each** while held. Only infantry can capture. A side is **defeated when it has no HQ, barracks or factory left**.

## Consequences

- **Good:** Keeps the map-control gameplay of v0.1 while the base becomes the real objective.
- **Good:** Losing production ends the game, so long hunts for a last tower are rare.
- **Cost:** Income from points competes with harvesters, which needs balance tuning.

## Alternatives considered

Destroy every structure: slow endings. Destroy only the HQ: one lucky rush ends the game.

## Related

- [ADR 0005](0005-harvester-economy.md)
- [ADR 0014](0014-fog-of-war.md)
