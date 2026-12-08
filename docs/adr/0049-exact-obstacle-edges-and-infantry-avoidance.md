# ADR 0049: Clearance from obstacles' real edges, and infantry that step around each other

- **Status:** Accepted
- **Date:** 2026-12-07
- **Area:** Navigation
- **Amends:** [ADR 0024](0024-navigation-rebuild.md) (the navigation rebuild)

## Context

Two movement issues were left from the navigation rebuild (ADR 0024).

**#8: the grid closed gaps between trees.** Every 2 m cell an obstacle's circle touched was blocked, and clearance was measured from the edge of those whole cells. A trunk could therefore cost up to a cell on each side.

Across the three maps, tree gaps closed to a soldier at their midpoint:

| Map | Gaps closed |
|---|---|
| Valley | 8 of 48 |
| River | 14 of 46 |
| Pass | 12 of 34 |

Some of these were 3.5 m wide, and 40 of 54 gaps over 5 m were closed to tanks.

**#33: units didn't steer around each other.** They steered straight at their next waypoint and were only pushed apart on contact. In a staged test, three rifle squads each way crossed head-on in the open and jammed: none had crossed after two minutes (558 unit-seconds blocked, 60 give-ups). Through a 6 m gap in a wall, the same crossing took 21.5 s.

## Decision

**Clearance from real edges (`world.js`, `chamfer`).**
- **How it's computed:** each cell within reach of a round obstacle (trees, rocks, sandbags, structures, walls, gates) starts from its exact distance to that obstacle's edge, and the chamfer transform spreads it outward as before.
- **What stays blocked:** a cell whose centre is inside a circle is still blocked.
- **What stays cell-based:** terrain (water, cliffs) and the map edge.
- **Gates:** they count only against the other side, as before.

**Infantry step around each other (`sim.js`, `avoid`, inside `follow`).**
- **The trigger:** a soldier following a path looks for a unit just ahead in its lane, within its radius plus 2.2 m and closer sideways than the two radii plus 0.3 m. It reacts only if that unit is stopped, slow or oncoming.
- **The response:** it edges past on the side away from that unit, harder the closer it is, if that side is walkable. If not, it tries the other side; if neither is open, it carries on straight.
- **The neighbour search:** a grid of units with 8 m buckets, rebuilt each tick, keeps the search local.
- **Vehicles are excluded.** They turn slowly and already back off and turn when stuck. Sidestepping made them weave: two tanks each way through a 10 m gap took 42 s with it and 25 s without.

## Consequences

**Staged tests (paired, `tests/movement_test.py`):**

| Test | Before | After |
|---|---|---|
| Tree gaps of 3–8 m open to a soldier | — | all, on every map |
| Tree gaps of 5–8 m open to a tank | — | 48 of 54 |
| Head-on in the open, 36 soldiers | none crossed in 120 s | all crossed in 11.5 s |
| Head-on through a 6 m gap | 21.5 s, 24 unit-seconds blocked | 16 s, 3 blocked |
| Tanks through a 10 m gap | 25.5 s | 25 s |

**AI-vs-AI, to 12:00 (12 runs over three maps; matches diverge, so not paired):**

| | Before | After |
|---|---|---|
| Stuck replans | 999 | 864 |
| Give-ups | 60 | 47 |
| Unit-seconds blocked | 4,923 | 4,742 |
| Path-search time | 3.0 s | 2.5 s |

One path search failed, where before there were none.

**The courses benchmark (`tests/nav_bench.py`):**
- **Comparable results:** arrival 100% and route efficiency 0.98–0.99, as before.
- **Searches:** fell from about 1,680 to about 170 per run.
- **Stuck replans:** rose from about 4 to about 24, as soldiers sidestepping briefly don't close on their goal. Give-ups are 0–2.
- **A caveat:** this benchmark lays its courses out across bases built by an AI-vs-AI opening. Changing movement changes those bases, so travel times aren't comparable between versions. The staged tests are.

**Pacing:** unchanged. 27 of 36 AI-vs-AI matches on target, the same as main.

**Left as is:**
- **Narrow gaps:** gaps of 2.6–2.9 m between trees still don't fit a soldier with margin on a 2 m grid.
- **Vehicles:** they still rely on being pushed apart and on backing off.
