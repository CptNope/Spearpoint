# ADR 0036: Keyboard rebinding, and battle feedback (scorch marks, rubble, deaths)

- **Status:** Accepted, extended by [ADR 0040](0040-controller-remapping.md) (controller buttons)
- **Date:** 2026-12-05
- **Area:** Input, rendering
- **Extends:** [ADR 0033](0033-settings-and-alerts.md) (the settings panel holds the bindings)

## Context

- **Rebinding:** v0.6 shipped sensitivity and invert Y per device (ADR 0033), but every key was hard-coded across `input.js`, `player.js`, `main.js` and the HUD help text. Left-handed players, AZERTY layouts and anyone who wants Sprint off Shift had no recourse.
- **Feedback:** the battlefield forgot every fight the moment it ended. Explosions left nothing behind, a destroyed building sank into clean grass, and every soldier died the same way, falling straight back whatever killed him and wherever it came from.
- **Constraints:**
  - **Draw calls:** instancing (ADR 0034) brought 190 units to 47 draw calls. New effects must not undo that.
  - **The simulation:** cosmetic effects must not touch the nav grid, targeting or anything the coming fixed timestep has to reproduce.

## Decision

### Keyboard rebinding

- **A new `bindings.js`** lists 18 actions, each with a default key and where it applies (the field, the command view, or both).
- **Physical keys:** bindings are stored as `KeyboardEvent.code`, so they stay in the same place on any layout. The help text shows the key's name.
- **One place to ask:** every handler asks `is(e, 'reload')` or `down('forward')` instead of naming a key. The HUD help builds its text from the current bindings.
- **Clashes swap:** binding a key that another action uses in the same view swaps the two and says so ("F was take control: that's now R"). Actions that never apply in the same view can share a key (Send squad and Halt can both be H).
- **Reserved keys:** Escape, Enter, F5, F11, F12, the OS key and 1–9 (control groups) can't be bound.
- **Always there:** the arrow keys always move, whatever is bound.
- **Where:** a Keyboard section in the settings panel (click an action, press a key; Escape cancels). Saved with the other settings, cleared by Restore defaults.
- **Not yet:** controller buttons. The pad layout follows platform convention and has fewer free buttons; remapping it is a separate piece of work (known issue #52).

### Battle feedback

- **Scorch marks:**
  - **What leaves one:** explosions of shell size and up within 3 m of the ground. That's artillery, tank and tower shells, wrecks and buildings. Rockets and grenades don't; air bursts don't.
  - **Drawing:** one instanced quad per mark, tilted to the slope, with a shader that draws a soft, ragged blotch. Each mark's fade rides in its instance colour, so the whole set is **one draw call**.
  - **Limits:** up to 120 marks, each fading out over its last 20 s of a 75 s life.
- **Rubble:**
  - **What:** a pile of 3–28 grey blocks, scaled to the footprint, where a structure is destroyed (not sold). It appears as the building sinks, also for walls and gates.
  - **Drawing and limits:** one instanced, shadowed mesh for every pile, up to 700 blocks. A pile lasts 150 s, settling into the ground in its last 6 s.
  - **Purely cosmetic:** rubble is not on the nav grid, so the ground is open to build on and to path through.
- **Deaths:**
  - **Where the hit came from:** `damage(t, amount, src, at)` records it. `at` is where a shell or rocket burst; for a bullet it's the shooter.
  - **Soldiers:** they fall away from the hit, turning onto their back or front, whichever is the smaller turn, with a little roll.
  - **Blasts:** a soldier killed by a blast is thrown clear, harder the closer he was, and kicks up dust where he lands.
  - **Vehicles:** a tank killed by a blast loses its turret 60% of the time; it goes up and lands askew on the hull. Other wrecks jolt and settle at a slight tilt.
  - **Only the model moves:** the unit's own position stays where it died.

## Consequences

- **Good:**
  - Every key can move, and every hint on screen shows the real key.
  - Fights leave a readable record: you can see where the artillery fell and where a base stood.
  - Deaths read as cause and effect.
  - Draw calls are unchanged: empty instanced meshes don't draw, and a busy battle adds two.
- **Guarded:** `tests/feedback_test.py`, 20 checks. It covers:
  - **Rebinding:** binding, the swap message, keys shared across views, reserved keys, Escape, persistence, the new key moving and reloading, the help text, and Restore defaults.
  - **Scorch marks:** made by a big ground blast, not by a small one or an air burst.
  - **Rubble:** made by a destroyed structure, not by a sold one.
  - **Deaths:** the direction a body falls, blast throws and where they land, lying down, and turret pops and landings.
- **Cost:**
  - **Fog:** scorch marks and rubble ignore fog, so a mark made out of sight shows (dimmed) under the shroud. This is a small information leak (known issue #53).
  - **Bodies:** a thrown body can clip into a nearby rock or wall; there's no collision for corpses.
  - **Death timing:** the death pose runs on the frame step, not the simulation. The fixed timestep should move it to interpolated state.
- **Related:** [ADR 0033](0033-settings-and-alerts.md), [ADR 0034](0034-instanced-units.md).
