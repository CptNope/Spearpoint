# ADR 0021: Weapon feel: shared-rig viewmodels, instanced tracers, layered synthesised sound

- **Status:** Accepted
- **Date:** 2026-12-04
- **Area:** Combat

## Context

Jeremy asked to improve the shooting. Firing felt flat: 1-pixel line tracers, a sphere flash, one noise burst per shot, a floating gun box in first person, and every weapon fully automatic.

## Decision

- **Viewmodel**: the possessed soldier's own rig (ADR 0020) at 80% scale, with hip and aim-down-sights positions per role, sway from turning speed, bob from movement, a reload dip, recoil kick, and a scope overlay for the marksman.
- **Recoil**: per-weapon camera climb, of which about 60% recovers automatically, plus a little random sideways kick.
- **Trigger types**: `semi: true` in `WEAPONS` (marksman rifle, rocket, tank cannon) fires once per press; the rest are automatic. Dry fire clicks, and R plays a reload sound.
- **Tracers**: one `InstancedMesh` of additive streaks moving at 340 m/s; **sparks** are another instanced mesh with gravity.
- **Muzzle lights**: a fixed pool of 3 point lights, so the shader's light count never changes and nothing recompiles mid-fight.
- **Impacts**: dirt kicks on the ground, sparks and grit on vehicles and structures, a small puff on soldiers (deliberately non-gory).
- **Sound**: each shot layers a band-passed crack, a falling-pitch thump and a delayed low-passed tail, with per-weapon voices, distance filtering and a compressor on the master bus. Hit and kill ticks confirm hits.

## Consequences

- **Good:** Each weapon looks, sounds and handles differently with no asset files.
- **Good:** All tracers cost 1 draw call, and so do all sparks.
- **Good:** Hitboxes now match the soldier model, so the player's shots land where the body is.
- **Cost:** The viewmodel shares the world's depth buffer, so it can clip into walls you're touching (known issue #19).
- **Cost:** Player shots got harder to land: the chest sphere shrank from 0.5 to 0.33 m to match the model. Logged in BALANCE.md.

## Alternatives considered

Sampled sounds: better quality, but they bring weight and licensing (ADR 0015). Sprite-based tracers: need billboarding per shot. A dedicated viewmodel model: duplicates the soldier's weapon art.

## Related

- [ADR 0020](0020-merged-vertex-colour-models.md)
- [ADR 0016](0016-asymmetric-combat.md)
- [ADR 0015](0015-synthesised-audio.md)
