# ADR 0026: A point-symmetric map, and the enemy handicap only against humans

- **Status:** Accepted, extended by [ADR 0039](0039-maps-river-and-pass.md) (every map is point-symmetric)
- **Date:** 2026-12-04
- **Area:** Gameplay

## Context

The docs said the map was mirrored through the centre. It wasn't:
- **Terrain:** mirrored points differed by 5.5 m in height on average, and red's base sat about 10 m above blue's.
- **Trees and rocks** were scattered at random over the whole map.

While units couldn't path (ADR 0024), the difference barely showed. Once they could, red won 68% of AI-vs-AI matches.

Red also fires 10% slower, as a deliberate handicap that goes easier on a human player. On a fair map that made blue win 71% of AI-vs-AI matches, so the soak test was no longer comparing equals.

## Decision

- **Terrain:** each half uses its own heights, and the halves blend across a 60 m band through the centre, so `h(x, z) = h(−x, −z)` everywhere. This keeps the hills on both sides rather than averaging them flat.
- **Scenery:** every tree, rock and sandbag is placed as a pair at (x, z) and (−x, −z). Point A's rocks mirror onto point C; point B's mirror onto itself.
- **Handicap:** red's fire delay is `AI.fireHandicap` (1.1) and applies only when a human plays. In `?auto=1` matches both sides are equal.

## Consequences

- **Good:**
  - Final pacing run: 36 of 36 matches in 10–25 minutes, blue 17, red 19.
  - The docs' claim about the map is now true.
- **Cost:** the map changed: every tree, rock and contour moved, so screenshots were regenerated, and it's half as many unique scenery placements.

## Alternatives considered

- **Averaging the terrain with its mirror:** symmetric, but the odd terms cancel and half the hills disappear.
- **Dropping the handicap altogether:** a fresh player benefits from it; measuring the AI fairly only needs it off in AI-vs-AI.

## Related

- [ADR 0010](0010-ai-commander.md): the AI commander
- [ADR 0023](0023-fast-soak-runs.md): fast soak runs, which made the bias measurable
- [ADR 0024](0024-navigation-rebuild.md): the pathfinding fix that exposed it
