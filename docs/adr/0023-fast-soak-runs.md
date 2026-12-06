# ADR 0023: Fast soak runs: no rendering and fixed steps, so pacing is measured over many matches

- **Status:** Accepted, amended by [ADR 0037](0037-fixed-timestep-and-seeded-simulation.md) (fast runs step the same 1/30 s tick as the drawn game, and matches are seeded)
- **Date:** 2026-12-04
- **Area:** Quality

## Context

The AI-vs-AI soak test rendered every frame in software (SwiftShader) at 16× speed, so one match took 5–12 minutes. Balance decisions rested on three or four matches, and match length varies widely from game to game: 12 matches of the same build ranged from 7:46 to 37:53. Four runs can't tell a real change from noise.

## Decision

`?fast=1` skips rendering, the overlay and the HUD, and steps the simulation a fixed 50 ms per tick, with up to 64 ticks per frame. Effects are still updated so their pools don't grow.

`tests/ai_vs_ai.py` runs three fast matches by default at 48× speed. It reports how many land in 10–25 minutes; `--strict` fails on any that don't, and `--render` plays one drawn match to check that the rendered game behaves the same.

With `G.aiDebug` set, the commander keeps a siege event log in `G.aiLog` (launches, assaults, target changes, call-offs) for diagnosing long matches.

## Consequences

- **Good:**
  - A full match takes 10–60 s of real time, so 12–36 matches per change is practical. Two run in parallel on a 2-core machine.
  - Deadlocks show up as outliers that can be frozen and inspected.
- **Cost:**
  - Fast mode uses a fixed 50 ms step. Rendered play caps at 50 ms but usually steps about 16 ms, so the two aren't bit-identical; the `--render` run is the cross-check.
  - Math.random isn't seeded, so a single match can't be replayed. Diagnosis relies on the event log and on freezing a match when a condition is met.

## Alternatives considered

- **A Node-only headless simulation:** the game modules import Three.js and touch the DOM, and separating them would be a large refactor for a test harness.
- **A seeded RNG:** worth doing later for exact replays, but it needs every `Math.random` call routed through one generator.

## Related

- [ADR 0013](0013-variable-timestep.md): the variable timestep the rendered game uses
- [ADR 0017](0017-testing-strategy.md): the testing strategy this extends
- [ADR 0022](0022-ai-siege.md): the change it was built to measure
