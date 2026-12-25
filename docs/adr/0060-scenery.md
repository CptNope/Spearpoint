# ADR 0060: Detailed scenery, drawn only where the camera looks

- **Status:** Accepted (the map editor shows these models since [ADR 0061](0061-ground.md))
- **Date:** 2026-12-25
- **Area:** Rendering

## Context

Trees, rocks, ore, sandbags, walls and gates were the last things made of plain shapes. Every map draws all of its scenery all the time, on screen or not, and a custom map can hold 4,000 trees, so giving each one hundreds of triangles needed a different way of drawing it.

## Decision

- **`src/scenery.js` draws all map scenery.** `world.js` says where each thing stands and gives it a plain built shape. `art.js` swaps in the detailed models when they load.
- **Only what's in view is drawn.** Each time the camera moves, things outside its view are left out, with room for the long evening shadows they cast into it. Beyond 45 to 60 m a lighter copy is drawn, about a quarter of the triangles.
- **Three trees and three rocks, mixed by position**, so a map always looks the same and the simulation's random numbers aren't used.
- **Same footprints.** Obstacles, cover and sight come from the map's data as before. The models are scaled to match them.
- **Walls, gates and gate doors** go through the pools like other structures (ADR 0056, 0057). There are few enough that they're drawn in full at any distance: a wall cut down further buckles.
- **`shrink.py` learned about nature:** it can make the lighter copy (`"same"`), keep natural colours (`"natural"`), and leave foliage unfolded (`"snap": false`). Pulled onto every needle, a tree's skin folds and can't be simplified.

## Consequences

- **Good:** detail near the camera, and a cost that follows what's on screen rather than the size of the map.
- **Cost:** up to two draw calls per model, near and far, and twice that with shadows.
- **The map editor** still shows the plain shapes.
