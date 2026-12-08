# ADR 0051: A map editor in the browser

- **Status:** Accepted
- **Date:** 2026-12-08
- **Area:** Maps, tools
- **Builds on:** [ADR 0050](0050-maps-as-data.md) (maps are data)

## Context

Players asked to make their own maps. The shipped maps should be editable by hand too: the river's capture points needed moving twice, each time by editing numbers in code.

Since ADR 0050, a map is plain data, so an editor only has to edit that data.

## Decision

**A second page, `editor.html`.** It opens from the start screen's Map editor button, on the map chosen there. It shares the game's renderer, lights, and ground, water and bridge meshes. `terrain.js`, split out of `world.js`, builds terrain from map data for both pages. The editor edits the arrays inside that terrain directly, so what you paint is what the game draws.

**Tools:**
- **Terrain brushes:** raise, lower, smooth and flatten. Brush size and strength are adjustable, with smooth falloff.
- **Water:** paint and dry the wet area, plus one water level for the map. Water shows only where the ground is below the level. Deep water is 0.6 m or more below it; shallower water is a ford.
- **Cliffs:** paint and clear impassable cells.
- **Objects:**
  - **Placed by clicking:** ore fields, sandbag arcs (they face the nearer base, and R turns them) and rocks.
  - **Bridges:** click one bank, then the other.
  - **Trees:** planted with a brush; scenery is removed with an eraser brush.
- **Select and move:** drag anything. Delete removes ore, sandbags, scenery and bridges. Bases and capture points can only be moved, because a map always has two of one and three of the other. The 1v2 enemy bases and their ore field can be moved too.

**Mirroring is on by default.** Every edit also happens at the mirror point through the map's centre, so maps stay fair as the shipped ones are:
- **Twins:** bases mirror each other, and so do points A and C. B stays at the centre while mirroring is on.
- **Other objects:** a moved object takes its twin along when one is at the mirror spot.
- **Turning it off:** applies to new edits only. The map check then notes that the map isn't mirrored.

**Level pads (on by default):** moving a base or a capture point levels the ground under it.

**The map check runs as you edit.** It applies the game's own rules:
- **Errors (the map can't be played):**
  - a base, point or ore field on deep water or a cliff;
  - soldiers or vehicles unable to get from one base to the other;
  - a point that soldiers can't reach from both bases.
- **Warnings:**
  - points that vehicles can't reach from both bases;
  - ore that harvesters can't reach, or a base with no reachable ore within 90 m;
  - uneven base ground;
  - bases closer than 160 m;
  - points inside a base, or ore crowding a base's buildings;
  - 1v2 bases on blocked ground;
  - a map that isn't mirrored.

Reach uses the game's clearance map: 2 m cells, distance to blocked ground and to every tree, rock and sandbag. A unit fits where clearance is at least its size class: soldiers 0.6 m, vehicles 2.75 m (the harvester, the widest), so vehicles need gaps of about 5.5 m. Regions are 4-connected, as in `world.js`. A "Show where vehicles can't go" overlay paints those cells: red where nothing passes, amber where only soldiers fit.

**Why reach is checked this way:**
- **The first check misread a map.** It flooded open ground with a fixed margin and passed a map whose fords only soldiers could cross.
- **That map stalled the game.** In an AI match on it, Red maxed out its army by minute 28 and its tanks never reached Blue's base. The AI had no route to attack along.
- **The new check flags it:** the same map is now an error, the overlay shows the fords in amber, and both rebuilt test maps that pass the check played to a finish.

**Saving and files:**
- **Save:** keeps the map in the browser, among the player's maps (`spearpoint.maps.v1`), and the game lists it after the shipped maps, marked "yours". A map saved while the check shows errors is a draft: it's kept, but not offered in the game until the errors are fixed.
- **Editing a shipped map:** saving keeps the result as one of the player's maps. The original is untouched.
- **Export:** a map file (`.json`), to share or move between browsers, or a game file (`src/maps/<key>.js`). The game file is how a shipped map is changed in the source.
- **Import:** reads a map file. A broken file is refused with the reason.
- **Unsaved work** is kept as a draft in the browser and comes back when the editor next opens.
- **Undo and redo:** 40 steps. Each brush stroke or object change is one step.

**Play-test** saves the map and opens the game on it. It is refused while the check lists errors.

**Controls:**
- **Mouse:** left uses the tool, right-drag turns the view, middle-drag or Shift+right-drag pans, and the wheel zooms.
- **Keyboard:** WASD pans and Q/E turn. Each tool has a key. M toggles mirroring, P toggles the overlay, and [ ] resize the brush. Ctrl+Z/Y undo and redo, Ctrl+S saves.
- **Touch:** one finger uses the tool; two fingers pan and zoom.

## Consequences

**What players can now do:**
- **Players' maps:** make their own maps and play them against the AI, in 1v1 and 1v2.
- **Shipped maps:** the river's points, for example, are now a drag in the editor and an exported game file.

**Code:**
- **`terrain.js`** is shared by the game and the editor.
- **The editor:** `src/editor/` has three files: `edit.js` holds the edits and checks (no DOM), `view.js` the drawing, and `editor.js` the page and input.
- **Tests:** `tests/editor_test.py` covers:
  - brushes, mirroring and undo;
  - objects and twins;
  - reach through a 4 m gap (soldiers pass, vehicles don't) and a 12 m gap (both pass);
  - drafts;
  - real mouse strokes and drags;
  - save, export, import, play-test, and a match on the saved map.

**Limits:**
- **Map size:** maps stay 440 m with the 110-cell grid. The format records both, so other sizes could come later.
- **Storage:** about 45 KB a map, so a browser holds about a hundred.
- **Sharing:** maps are shared as files. There is no online map browser.
- **Phones:** the editor works with touch, but it is built for a mouse and a big screen.
- **The AI:** it plays any map that passes the check. Unusual shapes, such as very long detours, may make it slower to attack than on the shipped maps.
