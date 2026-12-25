# ADR 0056: Structures draw through the instance pools

- **Status:** Proposed
- **Date:** 2026-12-24
- **Area:** Rendering

## Context

[ADR 0034](0034-instanced-units.md) pooled units and left structures alone as "static and few". They aren't few: every structure was 5–8 separate meshes, a wall segment was 3, and most were drawn again for shadows. Two full bases with walls (118 structures) took 669 draw calls, against 82 for a match start. Both armies on top added only 5.

## Decision

- Everything on a structure that never moves on its own is **merged into one vertex-coloured geometry per team and type** (`SHELL` in `models.js`), plus a footing per type.
- Those parts, tower heads, gate doors and level chevrons are drawn through the pools in `instancing.js`, like unit parts.
- Placement previews stay ordinary see-through meshes, because they're tinted one by one.
- The power plant's coil stays its own mesh, because its colour is per plant.

## Consequences

- **Good:** the cost no longer grows with the size of a base, only with the number of different structures in it. `tests/perf_test.py` holds it under 200 draw calls, shadows included.
- **Cost:** structures off screen are still sent to the graphics chip, as units are.
