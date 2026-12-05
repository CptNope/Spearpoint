# ADR 0030: Walls, gates that open for one side, and engineers the AI and the player's own soldier can use

- **Status:** Accepted
- **Date:** 2026-12-05
- **Area:** Game

## Context

- **Walls and gates** were the next v0.5 item: "Drag to build. They mark the nav grid."
- **Gates are the hard part.** They must be open to one side and closed to the other, but the navigation grid (ADR 0024) was a single grid shared by both teams.
- **ADR 0029 left two engineer gaps:**
  - The AI never captured (known issue #42).
  - An engineer you control couldn't capture (#43).

## Decision

- **Walls:**
  - A wall is a line of 2 m segments. Each is an ordinary structure (20 credits, 600 health), so targeting, damage, repair, selling and engineers all work on it unchanged.
  - **Placing:** click the start and then the end, or press, drag and release. Ghost segments show red where one can't go, and the card counts segments and cost. Shift carries on from the end.
  - **Rules:** a segment must be near your base, off trees, rocks, ore and points, and not on another structure.
  - **No route rule:** walls skip the vehicle-gap and "would block a route" rules. A wall that seals your production or docks off from the HQ is allowed with a warning, because building the ring first and the gate after is the natural order.
  - **Sight:** walls are low cover for line of sight, as in C&C, so towers fire over them. Shots fired by hand still hit them.
- **Gates:**
  - **What it is:** 200 credits, 1,500 health, about 7 m wide, so a tank fits. Dropped on your own wall, it snaps to the wall's line and replaces (and refunds) the segments under it.
  - **Navigation:** gates are recorded in a separate layer per owning team. Each team has its own clearance map, which treats the other team's gates as blocked and its own as open. `findPath`, `reachable`, `walkable` and the region cache take a team. Without gates the two maps are identical.
  - **Collision:** a gate pushes enemy units out and lets its own side through. The doors slide open when friendly units come within 8 m.
- **The route rule, revised:** "would block a route" now fails only for a spot that newly cuts something off. Without this, a base already sealed by walls would refuse every new structure. Walls check what is already cut off (`cutOffNow`) to warn.
- **AI breaching:** the AI doesn't build walls. When a tank can't reach the siege's current target from the rally, the wave targets the wall or gate segment that lies most nearly on the way. That is the one with the smallest distance rally → segment → target. One 2 m gap lets infantry through but not tanks, so the wave keeps widening it until tanks fit.
- **AI capture:**
  - When a siege's objective is a barracks or factory, the AI's engineer team follows the wave to its rally.
  - The team goes in once the objective is below 75%.
  - While the team is within 40 m and the objective is below 60%, the wave stops shooting the objective (`b.spare`, honoured in `findTarget`) so it isn't destroyed first.
- **Interact key:** F (controller A, a touch Capture button shown only when it applies). An engineer you control captures the structure it stands beside once it's below 50%; control passes to the next squadmate. The APC will reuse the key for mounting.

## Consequences

- **Good:**
  - Walls change the shape of an attack without stalemating the AI.
  - Gates make a real defensive layout possible.
  - The AI uses engineers as you can.
  - Navigation benchmark unchanged: 100% arrival, 0 failed searches, 0.09 ms per search.
- **Measured:**
  - **Breach:** in a probe with blue's base ringed by 134 segments and a gate, red's first siege broke 5 segments in about 35 s and went on to the barracks.
  - **AI capture:** red captured a vehicle factory in 3 of 12 matches. Engineers mostly die walking in under tower fire.
- **Cost:**
  - **Rebuild time:** the nav rebuild runs twice (once per team). It's a few milliseconds on a 220 × 220 grid, and only after obstacles change.
  - **AI walls:** the AI never builds walls (known issue #45).
  - **Weak spots:** segment-by-segment breaching aims at the most direct segment, not the weakest one, so it ignores a gate that would fall faster.
- **Related:** ADR 0006 and 0024 (navigation), ADR 0022 (sieges), ADR 0029 (engineers).
