# ADR 0034: Units draw through one InstancedMesh per part, while keeping their bone hierarchy

- **Status:** Accepted
- **Date:** 2026-12-05
- **Area:** Rendering

## Context

- **Draw calls grew with the army:** every soldier was 7–8 meshes (two thighs, two shins, body, the arms-and-weapon rig, a radio antenna, the engineer's pack), and every vehicle 3–10 (hull, turret, barrel, wheels, antenna). Shadow-casting parts are drawn twice.
- **Measured:** with about 190 units on the field the game made **1,227 draw calls** a frame (ADR 0033). The v0.6 target is under 400 at the population cap. Bigger maps (v0.7) need the headroom.
- **Constraint:** animation code poses soldiers by rotating Object3D nodes: hips, knees, shoulders, the aiming rig, turrets and barrels. Rewriting it as matrix maths would touch every animated part.

## Decision

- **Placeholders keep the hierarchy** (`instancing.js`): soldiers and vehicles keep their Object3D hierarchy exactly as before, but each part is now an invisible placeholder (`part(geo, material, shadow)`) instead of a Mesh. Animation code is unchanged.
- **One `InstancedMesh` per pool:** there's one pool per (geometry, casts-shadow) pair, created on first use and doubled when full (keeping what the frame has already written).
  - **Shared geometry:** part geometries were already cached per team and role. The two parts built per unit (antennas and the engineer's pack) are now shared too.
- **`flush()` once a frame, before rendering:**
  - **Matrices:** for each tracked unit root that is visible, it updates the subtree's world matrices and copies each visible part's matrix into its pool.
  - **What's skipped:** hidden roots are skipped. That covers enemy soldiers out of sight, APC passengers, and the soldier you control in first person. A part hidden on its own, like a vehicle's antenna, is skipped too.
  - **Clean-up:** roots that have left the scene are dropped.
- **Pools ignore culling:** they have `frustumCulled = false`. Culling per instance would cost more than drawing a few hundred off-screen soldiers on the GPU.
- **Wrecks leave the pools:** `detach()` replaces a dying vehicle's placeholders with ordinary meshes in a darkened copy of the material, cached per source material. There are only a few at once, and only for 13 s.
- **What stays as ordinary meshes:** muzzle flashes, selection rings, the harvester's ore load and the first-person viewmodel. They're visible rarely or one at a time.
- **Buildings aren't instanced:** they're static and few.

## Consequences

- **Good:**
  - **Draw calls:** 190 units draw in **47** draw calls, down from 1,227. A quiet start drops from 82 to 47.
  - **Frame time:** the software renderer used for tests went from 6 ms to 2 ms per frame.
  - **Triangles:** unchanged, so nothing is lost visually.
- **Guarded:** `tests/perf_test.py` checks the draw-call target and that one body is drawn per visible soldier. It also checks that out-of-sight enemies and APC passengers aren't drawn, and that a wreck leaves the pools darkened.
- **Cost:**
  - **No per-unit material:** a unit's parts can't have their own material any more. A future hit flash or team tint per unit would need an instance colour attribute instead.
  - **CPU work:** about 1,500 matrix copies a frame at the population cap. That's cheap, but it's work that rendering used to do implicitly.
  - **Code that looks for meshes:** `traverse(o => o.isMesh)` on a unit no longer finds its body parts. Code that needs them must go through `root.userData.parts`.
- **Related:** [ADR 0033](0033-settings-and-alerts.md) (where the baseline was measured), [ADR 0003](0003-es-modules-without-bundler.md) (ES modules without a bundler).
