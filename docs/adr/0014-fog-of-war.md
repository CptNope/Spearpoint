# ADR 0014: Fog of war: units seen by proximity, structures remembered once spotted

- **Status:** Superseded by [ADR 0032](0032-grid-fog-and-artillery.md)
- **Date:** 2026-12-03
- **Area:** Gameplay

## Context

An RTS needs scouting, but a full visibility texture is expensive, and first-person views can see across the map.

## Decision

Every 0.3 s, enemy units are marked `seen` if within 65 m of a friendly unit or 50 m of a friendly structure. Enemy structures become `known` once seen and stay on the minimap afterwards (dimmed when not currently seen). In the 3D world, unseen enemy units are hidden unless you control a unit within 95 m of them. Structures always render.

## Consequences

- **Good:** Cheap, readable, and you scout by moving units.
- **Good:** Structures as remembered ghosts match RTS conventions.
- **Cost:** **Leak:** enemy structures are visible in 3D before they're scouted if the camera looks at them. Accepted for now and listed under known issues.
- **Cost:** No line-of-sight occlusion, so hills and trees don't block vision.

## Alternatives considered

Grid visibility with a shader-darkened map: proper RTS fog, more GPU and code. Planned with artillery in v0.5, which depends on spotting.

## Related

- [ADR 0007](0007-capture-points-as-income.md)
