# ADR 0039: Three maps: a river with fords and a mountain pass join the valley

- **Status:** Accepted, amended by [ADR 0043](0043-river-island-bridges-and-water.md) (the river's island, bridges, dry fords and water) and [ADR 0041](0041-terrain-sight.md) (the passes are wider: about 20 m and 36 m) and [ADR 0042](0042-one-versus-two.md) (1v2 bases) and [ADR 0050](0050-maps-as-data.md) (maps are data: the terrain shapes are baked into each map's heights)
- **Date:** 2026-12-06
- **Area:** World, game flow
- **Extends:** [ADR 0026](0026-fair-map.md) (point-symmetric terrain), [ADR 0038](0038-skirmish-setup-and-ai-personalities.md) (the setup panel gains a map row)

## Context

- **One map:** every match was on the same open valley, with three capture points across the middle and no terrain that units couldn't cross.
- **The roadmap:** v0.7 asks for a river crossing and a mountain pass, chosen on the skirmish setup screen.
- **Built once:** the world is built once, when the page loads. Terrain, the navigation grid, ore fields, capture points and scenery are all module-level state, read by nearly every system.

## Decision

### Maps are data

- **Where:** `MAPS` in `config.js` gives each map its bases, capture points, ore fields, sandbag spots, how much scenery to scatter, and an optional `terrain` shape.
- **Fair by construction:** every map is point-symmetric through the centre (ADR 0026). A mirrors C, B sits at the centre, ore fields come in mirrored pairs, and every shape is built so that height and passability at (x, z) match (−x, −z).
- **Centre line:** both shapes follow the same S-bend (`midZ`, odd in x), and the capture points sit on it at the crossings.

### River crossing

- **The river:** a channel 22 m wide (5.5 m deep, water at −2.5 m) winds across the middle. Its banks are flattened along a 40 m corridor, so low ground elsewhere never floods.
- **Fords:** three fords, about 20 m wide and 0.35 m deep, at x = −110, 0 and 110. Each has a capture point on it.
- **Looks:** a translucent water strip follows the channel. The deep channel is teal, the fords pale gravel and the banks sand, on the terrain and the minimap alike.

### Mountain pass

- **The ridge:** about 26 m high, with an uneven crest (roughly 20–34 m) and flanks, splits the map.
- **Passes:** it's cut to the valley floor at three passes: a narrow one in the middle (about 14 m) and two wider ones on the flanks (about 30 m). Each has a capture point.
- **Looks:** bare rock on the slopes, snow above 24 m.

### Impassable ground

- **One test:** `terrainBlocked(x, z)` covers deep water in the channel and the ridge's slopes and crest.
- **On the nav grid:** it's marked once on the grid, like the map edge, so paths, placement and AI routing go around it with no further changes.
- **Units you drive** move by your input, not along a path, so they're stopped at the exact edge: they slide along the bank or the cliff foot instead of entering. Everyone else follows paths through clear 2 m nav cells.
- **No building:** structures can't be placed with any part of their footprint on water or cliffs ("Can't build on water or cliffs"). Scenery isn't scattered there either.

### Choosing a map

- **The panel:** a Map row is added at the top of the skirmish setup, with a one-line description of each map.
- **Picking a different map reloads the page** (about a second), because the world is built at load. The choice is saved first, so the reload comes up on the new map, and the start screen's background then previews it. `?map=` picks one for a single match.
- **End screen:** it names the map.
- **Why not rebuild in place:** rebuilding the world without a reload would mean tearing down and rebuilding terrain, nav grid, ore, points, scenery and fog. That's a large refactor for a choice made once per match.

## Consequences

- **AI with no changes:** the commander plays both new maps unchanged. Routing, rallies, harvesting and sieges all go through the nav grid. AI-vs-AI soaks, 12 matches each:

| Map | On target (10–25 min) | Median | Wins blue / red |
|---|---:|---:|---:|
| Valley | 12 of 12 | 15.4 | 8 / 4 |
| River crossing | 11 of 12 | 17.6 | 5 / 7 |
| Mountain pass | 10 of 12 | 19.7 | 5 / 7 |

- **Chokepoints make longer games:** they're easy to defend. The longest pass match (27:24) was decided by a wave breaking the defenders in a pass, not by units stuck at the cliffs.
- **Guarded:** `tests/maps_test.py`, 23 checks. It covers:
  - **Per map:** symmetry, a tank path base to base on open ground, exactly three crossings at least 12 m wide, points and ore on open ground, no building on water or cliffs (but on the bank), and a driven soldier stopping at the edge.
  - **The panel:** choosing a map reloads into it, and the end screen names it.
- **Costs:**
  - **Reloading:** changing map reloads the page.
  - **No line of sight from terrain:** the ridge doesn't block sight or fog, and units on either side of it see each other if they're in range. That's a candidate for later.
  - **Nav cells:** a driven unit can stand at the exact edge, inside a 2 m nav cell marked blocked. Paths from there start at the nearest clear cell.
  - **No 1v2 seat:** the river and pass maps are still 1v1. A map for 1v2 needs a third base.
- **Related:** [ADR 0026](0026-fair-map.md), [ADR 0024](0024-navigation-rebuild.md), [ADR 0038](0038-skirmish-setup-and-ai-personalities.md).
