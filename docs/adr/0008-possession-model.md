# ADR 0008: Possessed units become the acting leader; vehicles hand over their turret

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Gameplay

## Context

The signature feature: take over any unit, not just leaders. What should the rest of the squad do?

## Decision

Possessing a soldier makes them the **acting leader** (slots are swapped with the old leader), and the squad forms its wedge on you. G toggles follow or hold, and T sends the squad to the crosshair. Leaving converts a hold point into a move order. Vehicles: W/S throttle, A/D steer, and the mouse aims the turret, which fires only once it has lined up. A possessed unit takes 30% less damage and is harder for the AI to hit.

## Consequences

- **Good:** Clear, consistent mental model.
- **Good:** Leaving control never strands a squad.
- **Cost:** The damage bonus is a balance lever to watch.

## Alternatives considered

Possessing doesn't change leadership: the squad wanders off without you. A separate "hero" unit: against the brief of controlling any unit.

## Related

- [ADR 0004](0004-squads-as-universal-control-group.md)
- [ADR 0016](0016-asymmetric-combat.md)
