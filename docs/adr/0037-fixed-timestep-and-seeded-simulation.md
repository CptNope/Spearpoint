# ADR 0037: A fixed 30 Hz timestep with interpolated drawing, and a seeded simulation

- **Status:** Accepted
- **Date:** 2026-12-05
- **Area:** Simulation
- **Supersedes:** [ADR 0013](0013-variable-timestep.md) (variable timestep capped at 50 ms)

## Context

- **How it worked:** the simulation stepped once per drawn frame by however long the frame took, capped at 50 ms (ADR 0013). Fast soak runs stepped a fixed 50 ms instead (ADR 0023). Every random choice used `Math.random`.
- **Results depended on the frame rate:**
  - Fire rates rounded up to whole frames. A 0.1 s machine gun fired every 0.133 s in 50 ms soak steps, and somewhere between in the drawn game.
  - A match couldn't be replayed, so a bug seen once in a soak run couldn't be reproduced (known issues #3 and #28).
- **What's blocked:** saves, replays and any multiplayer need the same inputs to produce the same match.

## Decision

- **A fixed tick:**
  - The simulation always advances exactly 1/30 s per tick.
  - Each drawn frame banks its time and spends it in whole ticks. `?speed=N` banks N times as much.
  - A frame far behind (over 0.1 s per speed step) drops the rest, so a slow machine plays in slow motion rather than spiralling.
  - Fast soak runs step whole ticks with no drawing, up to 64 per frame.
- **Drawing between ticks:**
  - Before each tick, every unit's position and headings, and every shell's progress, are remembered.
  - Each frame draws them part of the way from the last tick to the current one: `renderSync(alpha, dt)`, with `alpha` the banked fraction of a tick.
  - The camera and the HUD's bars and order lines follow the drawn position.
  - A move of over 8 m in one tick (leaving an APC, a teleport) is drawn where it lands, not slid across.
  - Paused or frozen, the latest state is drawn as it is.
- **Drawing is out of the simulation:**
  - Unit and building visuals (`syncUnit`, `buildingVisual`) no longer run inside `sim()`.
  - The simulation counts down the dead and removes them. The death poses and sinking buildings run on their own frame clock, with their own copy of the body's heading.
  - Nothing drawn may write to simulation state.
- **Seeded randomness:**
  - A new `rng.js` holds an sfc32 generator whose whole state is four 32-bit numbers. `?seed=N` picks the seed; otherwise each match gets a fresh one (`G.seed`). It's seeded before the starting forces spawn.
  - Everything that can change the outcome draws from it (`R()`, `rr(lo, hi)`): hit rolls, damage spread, scatter, fire-rate jitter, scan timers, rally offsets, bail-out damage, the player's shot spread and every AI decision.
  - Purely visual randomness keeps `Math.random`: smoke, sparks, dust, muzzle flash spin, death poses, explosion offsets.
- **Fire rates hold exactly:**
  - A weapon that comes off cooldown part-way through a tick keeps the remainder (`carry`), so a 0.1 s gun averages 0.1 s at 30 Hz.
  - A weapon that has been idle starts from zero, so it can't bank shots.
- **Debugging:** `G.tick` counts ticks, and `G.haltAt = N` freezes the match on exactly tick N.

## Consequences

- **Good:**
  - The same seed plays the same AI-vs-AI match: twice in fast mode, and once drawn at the browser's own frame rate, with every unit, building, credit and the generator's state identical tick for tick. This was checked to 12 minutes; the test runs 2.5.
  - A soak match that misbehaves can be replayed by its seed.
  - Fire rates no longer depend on frame rate.
  - Fast soak runs now measure the same game that people play.
  - Motion stays smooth on high-refresh screens.
- **Guarded:** `tests/determinism_test.py`, 11 checks. It covers:
  - Same seed same match, drawn or not; a different seed, a different match.
  - The machine gunner's rate.
  - Interpolation at a quarter tick, and the jump guard.
  - Game time equal to ticks / 30.
- **Cost:**
  - **Same browser only:** `Math.sin`, `Math.atan2` and friends may differ in the last bit between JavaScript engines, so two browsers may drift apart (known issue #54).
  - **Players aren't recorded:** your own input is read once per tick but not recorded. Replaying a match you played needs an input log (v1.0 saves and replays).
  - **Latency:** drawn positions run up to one tick (33 ms) behind the simulation. Your own aim isn't affected (the camera turns every frame), but your soldier's movement is drawn from the interpolated position.
  - **Fast soaks:** they take about 1.5× longer in real time (33 ms ticks instead of 50 ms).
  - **Balance:** machine guns and other fast weapons now fire at their listed rate, which in soak runs is up to a third more often than before.
  - **A harvester bug surfaced:** the first soak on the new tick ran long (16 of 24 on target, median 21.6), and fire rates were suspected first. Restoring the old effective rates barely helped. The real cause was harvesters:
    - **What happened:** they checked whether they were mining before braking and acted on it after, so one that slowed below the mining speed during a tick drove home with a sliver of a load. The 30 Hz brake step hit that gap far more often, and income fell by almost half.
    - **The fix (0.6.1):** a harvester in ore with room waits until it has stopped.
    - **Result:** 24 of 24 on target, median 15.3. Fire rates were left at their listed values.
- **Related:** [ADR 0013](0013-variable-timestep.md), [ADR 0023](0023-fast-soak-runs.md), [ADR 0017](0017-testing-strategy.md).
