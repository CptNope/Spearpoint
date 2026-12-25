# ADR 0063: Timber bridges on stone piers

- **Status:** Accepted
- **Date:** 2026-12-25
- **Area:** Rendering

## Context

Bridges (ADR 0043) were flat brown slabs with stick rails, and after the ground got its textures (ADR 0061) they were the plainest thing left. A bridge can be any length from 8 to 200 m, 4 to 20 m wide, and follows a curve, so one detailed model can't be stretched to fit them all.

## Decision

- **`src/bridges.js` builds each bridge from parts:** boards, beams, kerbs, braced posts, two rails, stone piers with pointed ends, an abutment at each bank and gate pillars. Boards vary a little in shade, length and height.
- **The ground's picture gets a sixth texture, wood,** and piers use its rock. Each face carries its own texture coordinates, with the grain along the longest side, so nothing stretches.
- **All bridges are one mesh**, for the game and the editor.
- **`terrain.js` still decides where the deck is.** Boards lie within 2 cm of it, and a test checks that nothing stands in the way of units.

## Consequences

- **Good:** a bridge of any length looks built, and nothing about play changes.
- **Cost:** one draw call, about 3,900 triangles for a 33 m bridge, and 30 KB of texture.
