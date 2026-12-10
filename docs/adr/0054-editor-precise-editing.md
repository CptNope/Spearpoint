# ADR 0054: Precise editing in the map editor

- **Status:** Accepted
- **Date:** 2026-12-10
- **Area:** Maps, tools
- **Builds on:** [ADR 0051](0051-map-editor.md) (the map editor), [ADR 0053](0053-editor-robustness.md) (symmetry modes, robustness)

## Context

Editing was all by hand and one object at a time. You couldn't:
- place something at an exact spot;
- set a bridge's width or a sandbag arc's facing;
- move a group;
- repeat a piece of terrain you liked.

The camera never looked straight down, so judging distances and lining things up was guesswork.

## Decision

**A properties panel** (at the top of the right-hand panel) shows the selected object's exact values, as editable numbers:
- **Every object:** its position.
- **Bridges:** both ends and the half-width.
- **Sandbag arcs:** facing, in degrees.
- **Trees and rocks:** size and turn.

Edits go through `setProp`, which keeps the twin in step (positions to the twin spot, angles through the symmetry) and refuses values the format doesn't allow. A refused value changes nothing and the field goes back. Several selected objects show a count by kind and a Delete button.

**Selection:**
- **Mouse:** click selects, and Shift+click adds or removes. Shift+drag from open ground draws a box on screen and selects everything inside it.
- **Keyboard:** Ctrl+A selects everything but trees and rocks. Delete removes the selection, with twins, keeping two ore fields.
- **Moving:** dragging any selected object moves the whole selection by the same offset. Arrow keys nudge it 1 m (Shift: 10 m), one undo step each.
- **Twins:** when both an object and its twin are selected, only one is moved and the other follows as its twin, so symmetry holds.

**Copy and paste:**
- **Objects:** Ctrl+C or Ctrl+X copies or cuts the selected objects around their centre. Bases and capture points can't be copied, since every map has exactly its own.
- **Regions:** the **Copy region** tool (Y) copies a box of ground on the 4 m grid: heights, water, cliffs, and the objects in it.
- **Pasting:** Ctrl+V pastes at the cursor. Under a symmetry the paste is the clip plus its exact twin, turned or reflected to match. Anything within 2 m of its own twin spot goes onto it, once. The set goes in whole or not at all, so a nearly full list can't leave half a pair.
- **Terrain pastes:** these land on the grid. The outermost ring of vertices blends with what was there. Where a region and its twin overlap (across the centre or the midline), each height is averaged with its twin's, so the result doesn't depend on which copy went first.

**Grid and view:**
- **Grid:** off, 4 m, 10 m or 20 m, drawn on the ground (brighter every fifth line). While it's shown, placing, moving, bridge ends and pastes snap to it; hold Ctrl to place freely. The cursor readout shows the snapped spot.
- **Top view (F):** looks straight down, north up; F again returns to the previous angle. Turning the view by hand also leaves top view.

**Layout:** the tool list sizes itself to the space above the options panel, which changes height with each tool's help. Camera controls are listed under the map check instead of in every tool's help.

## Consequences

**Bugs the fuzzer found:** the robustness fuzzer now includes the new operations: property edits (with garbage values), group moves and deletes, object pastes and region pastes. Its first run found a symmetry break: a region pasted across the midline. A wider sweep (12 seeds × 3 modes × 3,000 edits) then found four more:
- pasting at the centre, which gave the pasted objects no twins;
- pasting into a nearly full list, where the twin half was cut off.

All five are fixed by the rules above, and the sweep runs clean.

**Tests:** `tests/editor_precise_test.py` (22 checks) uses real mouse and keyboard input to cover:
- **Properties:** with twins, refusals, and editing a field in the panel.
- **Selection:** box-select, group drag keeping symmetry, nudges, Delete with twins, and Ctrl+Z.
- **Copy and paste:** of objects, and of regions (at both spots, turned, with exact undo).
- **Grid and view:** snapping, Ctrl to place freely, and top view.

**Limits:**
- **Box-select** is a screen rectangle, so what it catches depends on the view angle. In top view it's a plain rectangle on the ground.
- **Regions** are copied on the 4 m terrain grid and keep their compass orientation. There's no rotating a region by hand; only its twin turns.
- **The clipboard** lives in the page, not the system clipboard, so it can't carry anything between tabs.
