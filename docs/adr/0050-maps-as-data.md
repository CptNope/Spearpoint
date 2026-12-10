# ADR 0050: Maps are data

- **Status:** Accepted
- **Date:** 2026-12-08
- **Area:** Maps, terrain
- **Amends:** [ADR 0039](0039-maps-river-and-pass.md) (maps) and [ADR 0043](0043-river-island-bridges-and-water.md) (the river's water and bridges)

## Context

The game is getting a map editor, so players can make their own maps and the shipped maps can be edited by hand.

Until now, each map's terrain was code in `world.js`:
- **Terrain shapes:** rolling hills from sine sums, with a named `terrain` shape laid over them. The river's channel, fords and island were formulas around a centre line `midZ(x)`. The pass's ridge and its gaps were formulas too.
- **Scenery:** trees and rocks were scattered from a seeded random stream, then filtered.

An editor can't edit formulas. And a map someone paints by hand has no formula at all.

## Decision

**A map is one plain object** (`src/mapdata.js` documents the format, `checkMap` validates it).

**Terrain:**
- **Heights:** the 111 × 111 grid of terrain vertices (4 m apart), stored as 16-bit centimetres in base64. This is exactly what is drawn.
- **Water:** either none, or one surface level plus a bitset of the vertices where it is drawn. Water only shows where the ground is below that level, so a painted area can be generous and the shoreline still follows the ground. *Amended by [ADR 0055](0055-editor-tools-and-sizes.md):* a map can have up to 8 levels, stored as `{ levels, at }` with a level index per vertex. One level keeps this form.
- **Paint and size** (*added by ADR 0055*): an optional ground paint byte per vertex, and the size, which is small (320 m), standard (440 m, the grid above) or large (560 m).
- **Cliffs:** a bitset over the 2 m nav cells, marking impassable ground such as ridges and rock faces.
- **Bridges:** straight segments `{x0, z0, x1, z1, w}`, at any heading, not just north–south.

**Game objects:**
- **Lists:** bases, capture points, ore fields, field sandbag arcs `[x, z, facing]`, and every tree and rock `[x, z, scale, turn]`.
- **1v2:** optional `vs2` gives the second enemy's bases and ore; otherwise the defaults from ADR 0042 are used.

**How the game reads it (`world.js`):**
- **Height:** read off the drawn triangles everywhere. There is no separate analytic height any more.
- **Impassable ground:** a cliff cell, or deep water (wet, more than 0.6 m below the level, and not on a bridge). The map edge stays blocked as before.
- **Colour:** follows the ground rather than the map's name:
  - grass to dry by height;
  - bed, ford gravel and sand by water depth;
  - rock on cliffs and steep slopes;
  - snow above 24 m;
  - dirt on pads, stains on ore.
- **Water surface:** a 2 m grid over the wet area. Only quads with water in them are drawn, using the same depth shader as before.
- **1v2 bases:** they aren't part of a map's terrain, so the game levels a pad under each at load and leaves out trees and rocks there.
- **Capture points:** still get their two sandbag arcs from code, because they follow the points wherever they are placed.

**Where maps come from (`config.js`):**
- **Shipped maps:** valley, river and pass are modules in `src/maps/`.
- **Players' maps:** kept in the browser under `spearpoint.maps.v1`, listed after the shipped maps as `custom:<id>`. A map that fails the check is left out.
- **Saves:** a save on a map that no longer exists reads as an empty slot.

**The shipped maps were baked, not redrawn.** `tools/bake_maps.py` ran the old procedural code and recorded every vertex height, the river's wet area, the ridge's cells, the bridges, and every tree, rock and field sandbag arc. The procedural code is gone; the bake tool is kept for the record.

## Consequences

**The maps look and play as before:**
- **Tests:** the maps test passes unchanged: mirroring, three crossings, points and ore on open ground, edge stops, bridges and water.
- **Screenshots:** the island, a ford and the pass look the same side by side.

**Small differences:**
- **Height off the vertices:** the analytic height was used for sight and colour between vertices; it is now the drawn triangles. This is more consistent: you see over the ground that is drawn.
- **Ore crystals:** they still use the seeded stream, but no longer follow the scenery in it, so their scatter inside each field differs.
- **Rocks:** their visual turn differs.

**Costs:**
- **Size:** each shipped map is about 45 KB of data, mostly heights.
- **Mirroring:** the format doesn't enforce point symmetry. The shipped maps are symmetric because they were baked that way. Fairness for player maps is the editor's job, with mirroring on by default.

**The tests' river centre line:** the sight and maps tests used `midZ` to find the river. They now carry that line themselves, since it describes how the shipped river was drawn, not anything the game reads.
