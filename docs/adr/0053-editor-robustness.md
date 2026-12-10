# ADR 0053: A map editor that's hard to break

- **Status:** Accepted
- **Date:** 2026-12-10
- **Area:** Maps, tools
- **Builds on:** [ADR 0051](0051-map-editor.md) (the map editor), [ADR 0052](0052-map-links.md) (links and files)

## Context

The editor worked when used as intended. But maps now travel between players as links and files, people keep editors open in several tabs, browser storage fills up, and any edit can fail part-way. Each of these could lose work or break a page:
- **Shared drafts:** every editor tab kept its unsaved draft in one slot, so two tabs overwrote each other's.
- **Blind saving:** saving replaced a map that another tab had saved in the meantime, without a word.
- **Half-done edits:** an error in the middle of an edit left the map half-changed and the tool stuck.
- **Script in map names:** a map's name went into the start screen's map list, and into the saved-games list, as raw HTML. So a shared map whose name was markup could run script on whoever opened it.
- **Damaged saves:** a saved game of the wrong shape crashed the start screen, and the game stayed unplayable until storage was cleared. One that looked right but was damaged inside loaded and then crashed every frame.
- **Weak checks:** `checkMap` checked the outline of a map, but not terrain size, value ranges, point names or counts.

Mirroring was also hard-wired as rotation about the centre.

## Decision

**Symmetry modes.** Every edit goes through one transform:
- **Rotate 180°:** about the centre, as the shipped maps are. This is the default.
- **Mirror north–south:** across the east–west midline, so north and south swap and left stays left.
- **Off.**

Each mode defines where a point, an angle and a grid vertex go, and where something that is its own twin must stay: the centre when rotating, the midline when mirroring. Any object placed within 2 m of its own twin spot snaps onto it, so a map never ends up nearly but not quite symmetric.

The symmetry check (`isMirrored`) covers heights, water, cliffs, bases, points, ore, trees, rocks and sandbags. A map opens in whichever mode it already follows, and the map check warns when it follows none.

**Saving safely:**
- **One draft per tab.** Unsaved work is kept per browser tab; `sessionStorage` remembers the tab across reloads. A reload brings the tab's own work back. Work from other tabs or earlier visits is listed under **Open → Unsaved work**, to recover or discard.
- **Revisions.** Each saved map has a revision number.
  - **Telling the tab:** when another tab saves the map you're editing, your tab says so.
  - **Asking first:** saving then asks whether to replace that version or keep both (this one as a copy).
- **Storage limits.** A full browser storage is reported, both when saving and when no backup draft can be kept. Clean drafts from other tabs are dropped first to make room. **Open** shows how much storage your maps use.

**Every input handler, and the render loop, runs guarded.** If anything throws:
- **The map rolls back:** the editor undoes to before the failed edit (its undo step), or does so whenever the map has become invalid.
- **The editor resets:** the tools reset, a draft is kept, and you're told.
- **The loop keeps running:** it schedules its next frame before doing any work.

**Hostile input is refused at the door:**
- **Input values:** every editing function ignores non-finite input (NaN, infinities).
- **Positions and sizes:** everything is kept on the map, and sizes are clamped to the format's limits.
- **`checkMap` validates a map completely:**
  - **Terrain and water:** exact terrain size, heights from −50 m to 80 m, water level and size, cliff size.
  - **Names:** a name of up to 40 characters, a description of up to 200, and points named exactly A, B and C.
  - **1v2 spots:** valid when present.
  - **Counts:** at most 4,000 trees, 2,000 rocks, 200 sandbag arcs, 40 bridges and 30 ore fields.
  - **Scenery:** tree and rock sizes in range.
  - **Bridges:** 2–10 m wide, 8–200 m long, both ends on the map.

**Names are text.** The start screen's map list, the saved-games list and the editor's map check all escape what they show.

**Saved games:**
- **Wrong shape:** a save of the wrong shape reads as an empty slot.
- **Damaged inside:** after restoring, the match is checked: real squads of real units with positions, and buildings with numbers. If that fails, the page starts a fresh match on the save's map and says the save couldn't be loaded.

## Consequences

**Bugs the fuzz test found:** `tests/editor_robust_test.py` throws 3,000 random and hostile edits at each mode, checking after every 50 that the map is valid, in range, on the map and still symmetric. Its first run found three bugs, all fixed:
- **The 1v2 defaults:** moving a 1v2 base on a map without its own 1v2 spots changed the shared defaults for every map. Those spots are now copied into the map first.
- **Symmetry:** levelling under a 1v2 base broke symmetry. Its twin spot is now levelled too.
- **Bridges:** moving a long bridge could push its ends off the map. Its ends now stay on.

**What else the test checks:**
- **Symmetry:** mirror mode, plus undo then redo returning exactly the same map.
- **Two tabs:** the warning, the question before replacing, and "keep both".
- **Drafts:** recovering another tab's draft, and a reload bringing back the tab's own.
- **Storage:** a full browser storage.
- **Errors:** a deliberate failure part-way through a stroke rolls back to the exact heights.
- **Hostile maps:** a map named with markup shows as text and runs nothing, and eleven kinds of damaged map are refused with a reason.
- **Saves:** both kinds of damaged saved game.

**Costs:** symmetry adds a lookup per edit. An edit takes 0.2–0.4 ms on average under the fuzzer.

**Limits:**
- **Drafts:** they live in the browser's storage alongside maps (about 5 MB per site). At most this tab's and six others' are kept.
- **What revisions guard:** saves of the same map. Two tabs editing different maps never conflict.
