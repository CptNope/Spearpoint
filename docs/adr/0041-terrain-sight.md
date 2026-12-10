# ADR 0041: Hills, ridges and river banks block sight

- **Status:** Accepted · Amended in 1.0.0-alpha.14 (#59): woods thin sight. Each fog cell holds its tree-crown cover; a ray's reach falls by `0.55 ×` that cover per cell crossed, and cells are hidden below 30%, unless the eye is 9 m or more above the cell's ground
- **Date:** 2026-12-06
- **Area:** Fog of war, world
- **Extends:** [ADR 0032](0032-grid-fog-and-artillery.md) (the fog grid). **Amends:** [ADR 0039](0039-maps-river-and-pass.md) (the mountain pass's passes are wider)

## Context

- **Fog ignored terrain:** each unit and structure stamped a plain disc of its sight radius into the 4 m fog grid (ADR 0032), so you could see through hills, and over the mountain ridge on the new pass map (known issues #49, #57).
- **Shooting didn't:** a shot's line of sight already sampled the ground between shooter and target, so fog and fire disagreed. You could see an enemy you couldn't hit.

## Decision

- **Rays instead of discs:**
  - Each eye casts rays outward across the grid, about one ray per 3 m of its sight circle's edge, sampling every 2.8 m.
  - Along each ray it keeps the steepest angle to the ground seen so far.
  - A cell is visible if something standing in it, 1.5 m tall (a soldier's head and shoulders), rises above that angle. The ground beyond a crest is hidden.
  - The 3 × 3 cells around an eye are always visible.
- **Eye heights:**

| Eye | Height above its ground |
|---|---:|
| Soldier | 1.7 m |
| Vehicle | 2.6 m |
| Structure | 90% of its height, at least 3 m |
| Tower | the same, + 2 m (a gun tower sees from about 7 m) |

- **Fixed ground heights:** they're sampled once per fog cell at load. Over the river, sight skims the water surface, not the riverbed, so you can see across to the far bank.
- **Terrain only:** trees and structures don't block sight on the fog grid. Trees still block a shot (unchanged).
- **The pass map, retuned:** with sight blocked, waves trickled through the narrow passes and were beaten piecemeal by defenders who could see further than them. The soak results:
  - **With the old widths:** 7 of 12 on target, 5 over 25 minutes, up to 39.
  - **The change:** the passes are widened, the central one from about 14 m to about 20 m and the flank ones from about 30 m to about 36 m.

## Consequences

- **Fog and fire agree:** an enemy behind a crest is neither seen nor in the line of fire.
  - **Hills matter on every map:** scouting high ground and holding crests is worth something.
  - **Towers see over low hills:** that's their height.
- **Cost:** about 0.045 ms per eye. Stamping both sides of a starting army takes about 1.3 ms, and a full army about 10 ms, every 0.3 s.
- **Measured:** AI-vs-AI soaks, 12 matches each:

| Map | On target (10–25 min) | Median | Longest | Before |
|---|---:|---:|---:|---|
| Valley | 10 of 12 | 16.2 | 36:00 | 12 of 12, median 15.4 |
| River crossing | 12 of 12 | 15.3 | 19:36 | 11 of 12, median 17.6 |
| Mountain pass (wider passes) | 10 of 12 | 15.5 | 49:37 | 10 of 12, median 19.7 |

- **The long outliers are siege grinds.**
  - **What happens:** one side builds 4–5 towers and stops attacking, and the other wears it down over 10–14 waves.
  - **Related:** that's the tower question (#56) seen from the other side: towers are poor value in open ground but hold a chokepoint well.
  - **Overall:** 32 of 36 matches on target (89%, against a 90% goal).
- **Guarded:** `tests/sight_test.py`, 11 checks. It covers:
  - **Pass:** nothing beyond the ridge is visible from its foot, the open ground behind is, the ground at an eye's feet always is, and an enemy over the ridge is neither seen nor in line of fire.
  - **Stamp cost:** under 8 ms for both sides.
  - **River:** water and the far bank are visible from the bank.
  - **Valley:** a crest hides the hollow behind it from below but not from the top, and a tower sees over it.
- **Not yet:** trees don't block sight on the fog grid (they're thin and many, and would roughly double the cost). AI scouting doesn't seek high ground on purpose.
- **Related:** [ADR 0032](0032-grid-fog-and-artillery.md), [ADR 0039](0039-maps-river-and-pass.md), [ADR 0038](0038-skirmish-setup-and-ai-personalities.md).
