# ADR 0043: The river reworked: an island with bridges, dry fords, and water with depth

- **Status:** Accepted · Points A and C moved off the fords onto the banks in 1.0.0-alpha.11 (they looked like they were in the river; see the BALANCE log) · Amended by [ADR 0050](0050-maps-as-data.md): the river is map data (heights, a wet area, bridge segments), not formulas
- **Date:** 2026-12-06
- **Area:** World, rendering
- **Amends:** [ADR 0039](0039-maps-river-and-pass.md) (the River crossing's layout and water)

## Context

Playing the River crossing (ADR 0039) showed three problems:

- **Points in the water:** the capture points stood in the river. The three fords sat 0.35 m *under* the water, so A, B and C were drawn in water and looked like they were floating.
- **The water looked off:** it was a flat, translucent sheet with one colour, no depth, no shoreline and no motion. Low ground away from the river was also painted with the riverbed colours, which on the overview looked like lakes that weren't there.
- **No bridges:** three identical fords made every crossing the same.

## Decision

### Layout

- **B's island:** the middle ford is replaced by an island, about 28 m across with a beach, carrying point B.
  - **Water all round:** the channel widens to pass round it, from about 22 m wide to about 60 m.
  - **Bridges:** two bridges join the island to the banks, one from each side, 33 m long and 9 m wide. They're the only way onto the island, so it's a narrow, contested chokepoint.
  - **Clear bridgeheads:** B's ring of rocks is left out on this map. The sandbag arcs at the bridgeheads stay as cover.
- **A and C** stand on gravel bars that rise 0.35 m clear of the water, rounded and widest mid-river: the fords. Points now stand on dry ground everywhere.
- **Still mirrored:** the island, the two bridges and the two fords mirror through the centre, so the map stays fair.

### Bridges

- **Deck height:** a bridge has its own deck height, a gentle arch between the ground at its two ends. `groundY` returns the deck on a bridge, so units, vehicles, shots and the camera use it.
- **Sight:** it skims the deck (`sightY`).
- **Under the deck:** the riverbed below stays deep, so the water is drawn under the bridge. The nav grid doesn't block the deck (`terrainBlocked` excludes it).
- **No building:** structures can't be placed on or right beside a bridge ("Can't build on a bridge"), and scenery isn't scattered there.
- **The model:** plank decks with stone kerbs, rails and posts on stone piers, merged into one mesh (one draw call for both bridges).

### Water

- **A custom shader** replaces the flat sheet:
  - **Depth:** each vertex of the water strip (2 m apart) carries the depth of the ground beneath. Shallows are pale and clear, the channel deep teal and more opaque.
  - **Shoreline:** foam rims every shore, gently pulsing.
  - **Ripples:** small waves drift across the surface. Grazing angles mirror more sky, and the sun glints off it.
  - **Fog:** the fog of war darkens it like the ground (fog.js hands it the fog texture), and distance fog applies too.
- **Only the channel:** water is drawn, and the ground painted in river colours, only within the channel. Low hollows elsewhere stay grass.

## Consequences

- **Points stand clear of the water:** at least 0.35 m above it (B's island, 3.6 m).
- **Soak, 12 AI-vs-AI matches on the river:**
  - **On target:** 11 of 12 in 10–25 minutes.
  - **Pace and balance:** median 18.1 (it was 15.3), blue won 4.
  - **The AI uses the bridges:** traced matches show B changing hands, and squads on the bridges most of the match.
  - **1v2 on the river:** the enemies won 6 of 6, in 12–18 minutes.
- **Guarded:** `tests/maps_test.py` gains 5 river checks: points above the water, decks above the deep channel, the island reached by bridge with fords at A and C, no building on a bridge, and the shaded, fogged water. That makes 28 checks.
- **Costs:**
  - **Fixed shape:** bridges are straight and along z, and placed by hand.
  - **Wall-clock ripples:** the water's animation runs on the wall clock (visual only, so determinism is unaffected).
  - **No river flow:** the water has no current; the ripples drift but don't flow downstream.
- **Related:** [ADR 0039](0039-maps-river-and-pass.md), [ADR 0041](0041-terrain-sight.md).
