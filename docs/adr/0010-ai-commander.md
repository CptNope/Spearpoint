# ADR 0010: A scripted build-order AI, with AI-vs-AI used as the test harness

- **Status:** Accepted, amended by ADR 0022 (sieges replace waves)
- **Date:** 2026-12-03
- **Area:** AI

## Context

The enemy must harvest, build, upgrade, defend and attack well enough to beat a casual player, without a complex planner.

## Decision

A commander that ticks every 2 s: keep harvesters per refinery → walk `AI.buildOrder` (buildings and `up:` upgrades), saving credits for the next item → train within caps → research with spare credits. Military ticks every 1.5 s: defend near the base, send two raiding squads to capture points, gather the rest at a staging point, and launch waves of growing size against the nearest player structure. The same AI can play blue (`?auto=1`), and fast AI-vs-AI matches (`?speed=16`) are the main balance and regression test.

## Consequences

- **Good:** Predictable and easy to tune. The build order is data.
- **Good:** AI-vs-AI caught real bugs: stalled harvesters and an AI that never saved up for refineries.
- **Cost:** It can be learned and exploited. Personalities and adaptive scouting are on the roadmap.

## Alternatives considered

Utility AI or GOAP: more emergent, much more work. Behaviour trees: good later for unit micro.

## Related

- [ADR 0013](0013-variable-timestep.md)
- [ADR 0017](0017-testing-strategy.md)
