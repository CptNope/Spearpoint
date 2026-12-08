# ADR 0024: Navigation on a 2 m clearance grid with size-aware paths

- **Status:** Accepted, extended by ADR 0030 (a clearance map per team, for gates) · Amended by [ADR 0049](0049-exact-obstacle-edges-and-infantry-avoidance.md) (clearance from real edges, infantry avoidance)
- **Date:** 2026-12-04
- **Area:** Simulation

## Context

Jeremy reported units getting stuck, especially around building placements and trees. A benchmark (`tests/nav_bench.py`) found:

1. **A\* had never worked.** The priority queue was declared `push(i, f)` but always called `push(f, i)`. Every search read a fractional priority as a cell index, found no neighbours, and failed after one step. That had been the case since v0.2. Units fell back to a straight line at the goal, so anything that wasn't line-of-sight ended up pressed into a wall. 64% of path requests failed.
2. **Trees could be invisible.** On the 4 m grid an obstacle marked only cells whose centre lay within its radius plus 1.2 m, so a 0.6 m tree often marked nothing.
3. **One grid for every size.** A 2.2 m-radius tank planned like a 0.45 m soldier.
4. **Placement made mazes.** Buildings could sit 2.5 m apart, which is too narrow for a vehicle, or on top of trees. Nothing stopped a building from cutting off a refinery dock or a factory exit.

Baseline over three matches, 28 courses each: rifle squads 100% arrived, tanks 75%, scout cars 72%; 21 give-ups and 319 unit-seconds blocked per match.

## Decision

- **Grid:** 2 m cells. Each obstacle marks every cell its circle overlaps.
- **Clearance map:** a two-pass chamfer distance transform, rebuilt lazily when obstacles change.
- **Size classes:** a unit plans for its class (infantry 0.6 m; vehicles their radius + 0.3 m) and uses only cells with at least that clearance.
- **Regions:** connected regions are labelled per class. An unreachable target is replaced with the nearest reachable cell instead of searching the whole map or failing.
- **Final approach:** if a target is open but too tight for the unit (a refinery dock), the path ends with one straight leg to it, and collision stops the unit where it touches.
- **A\*:** typed-array binary heap, octile heuristic, no corner cutting, and a soft cost that keeps paths about 2.5 m off walls. String pulling checks clearance along each line.
- **Getting unstuck:** stuck vehicles reverse and turn before replanning. A unit that gives up keeps its order, pauses 2.5 s and replans from where it stands.
- **Placement rules:**
  - 6 m between structures.
  - Not on trees, rocks or sandbags.
  - No spot that cuts a building exit, refinery dock or nearby ore field off from the HQ for the widest vehicle. The check is cached per spot and map state.
- **Counters:** `G.nav` counts every search, failure, millisecond, stuck replan and give-up for the benchmark.

## Consequences

- **Good:**
  - The benchmark went to 100% arrival for all three unit types over six matches (168 courses), with no failed searches.
  - A search costs about 0.05–0.1 ms; pathfinding totals under 20 ms per 150 s of play.
  - AI-vs-AI matches stopped stalling on stuck units, and pacing became more consistent (see BALANCE.md).
- **Cost:**
  - Bases spread out more, because of the 6 m gaps.
  - Three more typed arrays (BLOCK, CLR, region labels); with the A\* scratch and heap arrays, about 6 MB in all.
  - The clearance rebuild after every building change costs a few milliseconds.
  - Fixing A\* changed the game: tanks now arrive, so the AI's opening was retuned (ADR 0022's numbers were measured with the bug).

## Alternatives considered

- **Fix the one-line heap bug only:** A\* worked, but the old array heap made fast-mode matches many times slower, and trees and vehicle size were still wrong.
- **A navmesh:** better for open terrain, but it must be rebuilt when buildings appear; the grid updates incrementally and stays simple ([ADR 0006](0006-grid-astar-navigation.md)).
- **Flow fields per destination:** good for crowds heading to one place; most of our orders go to different places.

## Related

- [ADR 0006](0006-grid-astar-navigation.md): the grid A\* this amends
- [ADR 0022](0022-ai-siege.md): sieges, whose pacing had to be re-measured
- [ADR 0026](0026-fair-map.md): the symmetric map that followed
