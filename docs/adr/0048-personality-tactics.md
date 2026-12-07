# ADR 0048: A tactic for each personality: walls, an assault APC, a spotter

- **Status:** Accepted
- **Date:** 2026-12-06
- **Area:** AI
- **Amends:** [ADR 0038](0038-skirmish-setup-and-ai-personalities.md) (personalities)

## Context

The personalities (ADR 0038) differed only in their plans: build order, wave timing and size, army mix. Three things the game lets a player do were never done by the AI:

- **Walls (#45):** it never built walls or gates, only broke through the player's.
- **APCs (#48):** it used its APC only to carry engineers, never to ferry infantry into an assault.
- **Artillery (#50):** it used artillery lightly, and never placed spotters on purpose.

Each is a natural fit for one personality, and gives that commander a recognisable style.

## Decision

### The tactics

Each tactic is switched on by a personality's settings in `config.js` (`AI` defaults leave all three off).

**Turtle: walls in.** A `wall` step in its build order, after the barracks upgrade (`layWall`):
- **The arc:** an arc across the approach to its base, about 57° wide.
- **How far out:** at 60 m from the headquarters, or 52 or 46 m, whichever is the first where at least 60% of the segments fit.
- **The gate:** in the middle, facing the map centre.
- **The ends stay open,** so the base keeps a front door without sealing in its own harvesters and waves. Segments that can't be placed (rocks, ore, other structures) are skipped.
- **The cost:** about 25–32 segments plus the gate, 700–850 credits.
- **No room:** if none of the three radii works, it gives up and moves on rather than stalling the build order.

**Rusher: rides one squad in (`apcTick`).** It keeps one APC beyond the engineers' taxi.
- **Loading:** when a wave launches, an infantry squad of the wave boards the APC, which drives to that squad's rally.
- **The drop:** when the assault starts, the APC drives at the squad's target and lets them out within 22 m of it, or sooner if the APC falls below 40% health. The squad then attack-moves on the target.
- **After the wave:** the APC goes back to the staging point.

**Tech: spots for its artillery (`spotTick`).** It keeps up to two artillery pieces (others keep one) and a scout car.
- **The spot:** during a siege the car parks about 86 m from the objective, on the rally side. That's close enough to see the defenders (a scout car sees 95 m) and at least 15 m outside every known tower's reach.
- **Why it matters:** artillery fires at whatever its side can see, so the defenders become targets as well as the towers.
- **Hurt cars hand over:** below half health a car goes home to the factory to be repaired, and a healthy one takes over.
- **Losses:** after losing a car outright, it waits 2 minutes before sending another.

### How a wave treats them

- **Spotters** are kept out of waves.
- **Riders:** squads riding in, or boarding, an assault APC are skipped by the wave's order loop until they're let out.

## Consequences

**Measured** (AI-vs-AI, red plays the personality against Balanced unless stated). "Before" re-measures the current release. That re-measure is new: the last numbers dated from before the cannon-tower change (1.0.0-alpha.4).

| Red | Opponent | Before | After | Notes |
|---|---|---|---|---|
| Turtle | Balanced | 5 of 12 (42%) | 17 of 24 (71%) | walls in in 22 of 24; Balanced's waves break more often against it (3.3 per match, was 2.6), and none stall |
| Rusher | Balanced | 10 of 12 (83%) | 18 of 24 (75%) | 56 drops in 24 matches |
| Tech | Balanced | 5 of 12 (42%) | 7 of 12 (58%) | artillery fires about 35 shells a match (was 9) |
| Turtle | Rusher | — | 7 of 24 (29%) | |
| Tech | Rusher | — | 4 of 12 (33%) | |

- **The tactics work as designed.** Walls make the Turtle much harder to break. The Tech commander's artillery is now a real threat. The APC is a visible style for the Rusher without changing its strength.
- **Outside the ~60% target (ADR 0038):**
  - **The Rusher (#63)** beats every other plan 67–75%. That predates these tactics: it already won 83% against Balanced in the re-measured baseline. The cannon-tower change probably caused it, since stronger cannon towers hurt tank-heavy plans and barely touch an infantry-heavy one.
  - **Plan tweaks didn't move it.** Three changes to the Rusher's plan (waves every 90 s, the first wave at 5:00, 7 infantry squads) changed nothing measurable, so they were reverted. Two changes to the Turtle's (building the wall later, dropping an early tower upgrade) didn't move it either, and were reverted too.
  - **Balanced** is now the weakest plan.
  - **Next:** a rebalancing round is the next step. It isn't part of this decision.
- **What a player sees:** a walled Turtle base, rifle squads getting out of an APC beside a target, and artillery shelling defenders who stand back from the line.
- **Tested:** `tests/tactics_test.py` checks each personality uses its tactic, and that Balanced uses none.
