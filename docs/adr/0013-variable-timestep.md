# ADR 0013: Variable timestep capped at 50 ms, with a speed multiplier

- **Status:** Superseded by [ADR 0037](0037-fixed-timestep-and-seeded-simulation.md) (fixed 30 Hz tick, seeded simulation)
- **Date:** 2026-12-03
- **Area:** Simulation

## Context

The simulation runs inside `requestAnimationFrame`. Testing needs matches to run faster than real time.

## Decision

Each frame runs `sim(dt)` with `dt = min(frame time, 50 ms)`, repeated `?speed=N` times (1–16). Rendering happens once per frame. Pause stops the sim but not the renderer.

## Consequences

- **Good:** Simple to write, and it degrades gracefully: a slow machine plays in slow motion instead of tunnelling.
- **Good:** `?speed=16` makes AI-vs-AI balance runs practical.
- **Cost:** **Not deterministic.** The same inputs don't replay the same match, which rules out lockstep multiplayer and replays until the simulation moves to a fixed step with a seeded random generator. Recorded as a known risk on the roadmap.
- **Cost:** At very low frame rates the 50 ms cap slows the whole game down.

## Alternatives considered

A fixed 30 Hz step with an accumulator and interpolation: deterministic and replay-friendly, but more work, and all `Math.random` calls would need replacing. Planned before any multiplayer work.

## Related

- [ADR 0010](0010-ai-commander.md)
