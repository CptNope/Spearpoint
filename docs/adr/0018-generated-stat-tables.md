# ADR 0018: Stat tables in the docs are generated from config.js

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Docs

## Context

ADR 0009 put all tuning in `src/config.js`, but left the docs' stat tables to be updated by hand, and they'd drift with the first balance pass.

## Decision

`tools/gen-docs.mjs` imports `src/config.js` and rewrites every block between `<!-- gen:name -->` and `<!-- /gen:name -->` in `docs/GAME_DESIGN.md` and `docs/BALANCE.md`: structures, upgrades, research, units, weapons, DPS, time-to-kill, harvester income and AI settings. `--check` exits non-zero when a table is stale, and the docs workflow runs it. The upgrade-cost formula moved into `config.js` (`upgradeCostFor`) so the game and the docs share it.

## Consequences

- **Good:** The docs can't drift from the game, and balance passes just rerun the generator.
- **Good:** The derived maths (DPS, time-to-kill, credits per minute) is now visible and reviewable.
- **Cost:** The DPS maths copies the hit-chance formula in `sim.js`. If combat rules change, update both (they're commented as linked).
- **Cost:** Needs Node 22 or later to run the generator (ESM syntax detection). Players don't need Node.

## Alternatives considered

Hand-maintained tables: they drift. Rendering the tables in-game: useful later for an encyclopedia screen.

## Related

- [ADR 0009](0009-data-driven-tuning.md)
