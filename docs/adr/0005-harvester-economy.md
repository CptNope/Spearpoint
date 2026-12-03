# ADR 0005: Harvester-and-refinery economy, with refineries allowed at any ore field

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Gameplay

## Context

Jeremy asked for "resource harvesting" in a traditional RTS. The options were C&C-style harvesters, StarCraft-style workers with two resources, and Company of Heroes territory income.

## Decision

One resource (ore). **Harvesters** drive to ore fields, fill up to 300, return to the nearest refinery dock and unload into credits. Fields hold 10,000 ore and regrow slowly. **Refineries ignore the build-radius rule when placed beside an ore field**, which is how players and the AI expand.

## Consequences

- **Good:** Easy to read on screen: gold crystals, a fill bar on the harvester, credits ticking up.
- **Good:** Harvesters are juicy targets, and possessing one is a fun bit of "drive the truck".
- **Good:** Expansion creates map tension: the flank fields are rich but exposed.
- **Cost:** One resource gives less economic depth than two. Power (v0.4) adds a second constraint.
- **Cost:** In AI testing, expansion was needed: without the refinery exception both economies stalled once home fields ran dry.

## Alternatives considered

Workers with two resources: more UI, more micro. Territory-only income: no harvesting, which goes against the brief.

## Related

- [ADR 0007](0007-capture-points-as-income.md)
