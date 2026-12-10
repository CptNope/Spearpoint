# ADR 0055: More terrain tools, water at several levels, ground paint and map sizes

- **Status:** Accepted
- **Date:** 2026-12-10
- **Area:** Maps, tools
- **Builds on:**
  - [ADR 0050](0050-maps-as-data.md) (the map format, amended here);
  - [ADR 0051](0051-map-editor.md) (the map editor);
  - [ADR 0053](0053-editor-robustness.md) (symmetry, fuzzing);
  - [ADR 0054](0054-editor-precise-editing.md) (precise editing).

## Context

The editor's terrain tools were raise, lower, smooth and flatten. Getting the features that make a map play well took a lot of hand work:
- a hill with a way up;
- a high ground you can only reach from one side;
- a road that reads as a route.

The format allowed only one water level, so a lake on high ground and a river below it couldn't both exist. Every map was 440 m, the right size for 1v1 but cramped for 1v2 and slow for a quick game.

## Decision

**Four new tools:**
- **Ramp (U):** click the bottom, then click the top. It lays an even slope between the two ground heights, as wide as the brush, blended into the ground at its edges. It also cuts through any cliff in its path, so a ramp up the side of a cliff-edged plateau is a way up.
- **Roughen (J):** adds bumps. Each grid vertex has a fixed bump, the same at its twin, so strokes build on each other and symmetry holds.
- **Plateau (L):** raises the ground under the brush to a flat top a set height above where the stroke started (2–20 m).
  - **Cliff edges** (on by default): when the stroke ends, every 2 m cell whose corners differ by 2.5 m or more becomes cliff. A plateau is walled in until a ramp or a gap leads up.
  - **The map check** already warns when an ore field, base or point can't be reached, so a walled-in plateau shows up straight away.
- **Paint (N):** paints the ground Road, Sand, Rock or Meadow, or erases paint. Paint is looks only: it changes the ground's colour in the editor and the game, not how units move.

**Water at up to 8 levels.** A Water picker above the level slider lists the map's levels and New level:
- **Picking a level:** the slider moves all the water at that level, and the water brush paints at it.
- **Picking New level:** the slider sets the height the next water goes in at.

A map with one level behaves as before, since its one level is picked when it opens. When a stroke would need a ninth level, it's refused with a note. Water at a level fills only where the ground is below it, blocks where it's more than 0.6 m deep and fords where shallower, all by that level.

**Map sizes:**
- **The three sizes:**
  - **Small:** 320 m.
  - **Standard:** 440 m, every shipped map.
  - **Large:** 560 m.
- **The grid:** stays 4 m in every size.
- **New maps:** New map asks for the size. Starting bases, capture points, ore and the 1v2 spots are scaled to match, and so are the 1v2 defaults for a map without its own.
- **The game:** fog, pathfinding, the minimap and the camera take their size from the map.

**The format (ADR 0050, amended):**
- **One level:** water keeps the `{ level, wet }` form.
- **Several levels:** water is stored as `{ levels: [...], at }`. `at` is one byte per vertex (base64), 0 for dry or 1–8 for the level.
- **Paint:** an optional `paint` field, one byte per vertex (0 none, 1–4 the paints). It's left out when nothing is painted.
- **Effect:** shipped maps and every map made before this pack exactly as they did, and old saves and links still load.
- **Validation:** `checkMap` checks sizes against the three allowed. It checks that `at` and `paint` are exactly one byte per vertex with values in range, and that levels are within −20 to 40 m.

**Copy region** carries water levels and paint, so a pasted pond keeps its height even when pasted among other levels.

**The tool list** goes to two or three columns when one wouldn't fit above the options panel on a wide screen, so every tool stays in view. On a screen too short even for three, it's one column that scrolls.

**Hardening:** every height a brush writes must be a finite number or the old height stays. Ramps need both ends on the map, and their width is capped at 40 m.

## Consequences

**Benefits:**
- **Shapes in a few strokes:** high ground, valleys with a single entrance, roads and terraced water.
- **The map check:** it already knew reachability, so a plateau without a way up is flagged straight away.

**Costs:**
- **Map data:** a map with several levels or paint is about 12 KB larger before compression (two bytes per vertex for a standard map). Links compress it well, since most bytes are 0.
- **Large maps:** they are 1.6 times the area of standard. Pathfinding and fog grids grow to match. One AI match on a large map ran at the same simulation speed in the tests, but very busy large maps on slow phones are untested.
- **Level picking:** the slider moves the picked level, not just new water. That is how one-level maps always worked. Adding a second level means picking New level first, which the picker's tooltip explains.

**Testing:**
- `tests/editor_tools_test.py` checks the tools, levels, paint and sizes in the editor and plays the new maps in the game.
- The robustness fuzzer now uses the new tools on small, standard and large maps.
