# ADR 0006: A* on a 4 m grid with string pulling

- **Status:** Accepted, amended by ADR 0024 (2 m clearance grid, size classes; the original heap never worked)
- **Date:** 2026-12-03
- **Area:** Simulation

## Context

v0.1 steered straight at targets and was pushed out of obstacles. With buildings that block large areas, units got stuck behind bases.

## Decision

A 110 × 110 grid of 4 m cells, with obstacles marked by reference count (trees, rocks, buildings; unmarked on destruction). A* with 8-way moves and no corner cutting, then string-pulling with grid line checks. Leaders, vehicles and harvesters path. Followers only path when more than 14 m from their slot. Stuck units repath after 1.5 s without progress.

## Consequences

- **Good:** Simple, fast (A* is capped at 14k iterations), and it handles buildings appearing mid-game.
- **Good:** Reference counts make add and remove symmetric.
- **Cost:** 4 m cells close small gaps between trees.
- **Cost:** No flow fields, so big groups bunch at chokepoints. Separation handles it acceptably.

## Alternatives considered

Navmesh (recast): best quality but a heavy dependency. Flow fields: great for big blobs, more work. Revisit when unit counts grow.

## Related

- [ADR 0004](0004-squads-as-universal-control-group.md)
