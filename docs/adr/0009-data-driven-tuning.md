# ADR 0009: All tuning numbers live in config.js

- **Status:** Accepted, amended by [ADR 0018](0018-generated-stat-tables.md)
- **Date:** 2026-12-03
- **Area:** Code structure

## Context

Balance changes are constant in an RTS, and scattering numbers through logic causes bugs.

## Decision

`src/config.js` holds weapons (with damage multipliers by target class), infantry, squads, vehicles, buildings (with per-level multipliers), upgrades, research, economy and the AI build order. Logic only reads these tables.

## Consequences

- **Good:** The design doc's stat tables come straight from one file.
- **Good:** Balance passes don't touch logic.
- **Cost:** ~~The tables and docs must be kept in sync by hand.~~ Resolved by ADR 0018: the tables are generated.

## Alternatives considered

JSON files: no comments, and a fetch() before boot.

## Related

- [ADR 0018](0018-generated-stat-tables.md)
