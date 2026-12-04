# ADR 0020: Models built from merged, vertex-coloured parts

- **Status:** Accepted
- **Date:** 2026-12-04
- **Area:** Rendering

## Context

Soldiers needed knees, arms holding their weapons, a distinct weapon per role and more detail, but each soldier was already about 9 separate meshes, and draw calls were the main performance risk (known issue #2).

## Decision

Every **rigid piece** of a model (a thigh, a shin, the body, the arms-and-weapon rig, a tank hull, a turret) is built from many primitives, **merged into one `BufferGeometry` with baked vertex colours**, and drawn with one shared flat-shaded material (`VCM` in `models.js`). Merged geometry is cached per team and role, so all soldiers share it. A soldier is 6 visible meshes: 2 thighs, 2 shins (knee joints), body, and the aiming rig. The **same rig geometry is the first-person viewmodel**, so what you hold in first person matches what others see.

## Consequences

- **Good:** Far more detail at fewer draw calls: about 30 primitives per soldier in 6 draw calls (was 7).
- **Good:** Team colours, roles and the viewmodel all come from one definition.
- **Good:** Moving to `InstancedMesh` later (v0.6) only needs per-part instance matrices, because the parts already exist.
- **Cost:** Colours are baked: changing a team colour means rebuilding the cached geometry. Burnt vehicles still darken through a cloned material.
- **Cost:** Parts within a merged piece can't animate on their own (fingers and magazines are static).

## Alternatives considered

glTF models: richer, but they need an asset pipeline (ADR 0011). Keeping one mesh per primitive: simplest, but draw calls grow fast. Skinned meshes: overkill for rigid low-poly parts.

## Related

- [ADR 0011](0011-procedural-low-poly-art.md)
- [ADR 0002](0002-three-js-static-site.md)
