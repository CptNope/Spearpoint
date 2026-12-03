# ADR 0004: Every unit belongs to a squad, and a vehicle is a squad of one

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Gameplay

## Context

Infantry fights in six-soldier squads that follow a leader. v0.2 adds vehicles that act alone. Selection, orders, the army list, possession and AI all need to handle both.

## Decision

Model **every controllable unit as a member of a Squad**. A vehicle is a squad of one (`type: 'veh'`). Orders (`move`, `amove`, `attack`) target the squad. The leader pathfinds and followers keep a wedge formation around it.

## Consequences

- **Good:** One code path for selection, orders, the HUD list and AI military logic.
- **Good:** Possession works the same everywhere: possessing a soldier makes them leader, and a vehicle is already its own leader.
- **Cost:** Callsigns for vehicles are just the vehicle name and a number.
- **Cost:** Mixed formations (tanks escorting squads) need a higher-level "group" concept later.

## Alternatives considered

Separate vehicle and infantry systems: duplicated order and selection logic. An ECS: overkill for this size.

## Related

- [ADR 0008](0008-possession-model.md)
