# ADR 0017: Testing with AI-vs-AI matches and scripted browser sessions

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Quality

## Context

Most bugs in an RTS come from interacting systems (economy, AI, pathing) and only show up over minutes of play. Unit tests of pure functions would miss them, and a test framework would add tooling.

## Decision

Two layers, both in `tests/` and run with Python Playwright and a headless browser:
1. **AI-vs-AI soak test** (`?auto=1&speed=16`): a full match must reach victory or defeat with no console errors, and the script logs economy, structures and armies every minute of game time.
2. **Scripted player session**: place a structure, wait for it to build, upgrade it, train a tank, take control of it, drive and fire in both views, and check the harvester cycle.
The harness serves the repo through Playwright's request routing, so no server process is needed. `tools/gen-docs.mjs --check` keeps the docs honest, and the docs workflow runs it on every push.

## Consequences

- **Good:** Both layers caught real bugs during v0.2: stalled harvesters, an AI that never saved up for expansions, a squad named Bravo at start, and a damage tint that stayed on screen.
- **Good:** The tests exercise the real game, not mocks.
- **Cost:** Software rendering is slow, so frame-rate measurements need real hardware.
- **Cost:** The soak test's outcome is random. It asserts that the match finishes cleanly, not who wins.

## Alternatives considered

Vitest unit tests: good for the A* and economy maths later, but they need npm.

## Related

- [ADR 0010](0010-ai-commander.md)
- [ADR 0013](0013-variable-timestep.md)
- [ADR 0018](0018-generated-stat-tables.md)
