# ADR 0059: Smoke, fire and dust from one sheet of lit sprites

- **Status:** Proposed
- **Date:** 2026-12-24
- **Area:** Rendering

## Context

Smoke, fire and dust were see-through spheres, each with its own material and draw call. Next to the detailed models (ADR 0057, 0058) they looked like glass balls, and a big fight could add dozens of draw calls, which ADR 0036 says effects mustn't do.

## Decision

- **One sheet of sprites** (`assets/fx/puffs.webp`), made by `tools/fx/puffs.py`: clouds grown from noise, with no outside art. It stores which way each billow's surface faces, how open it is to the sky and how thick it is, not a finished picture.
- **The shader lights them** with the scene's sun and sky, so smoke is bright on the sunny side from any camera angle. The same sprite goes from fire to soot as its heat drops, and the folds stay hot longest.
- **One draw call for everything** (`src/puffs.js`), sorted back to front. Smoke covers what's behind it and flashes only add light, in the same pass.
- **No hard edges:** sprites fade where they meet the ground and close to the camera, and are depth-tested slightly nearer than they are, so walls and hulls don't slice them.
- **Explosions say what blew up:** a shell throws up earth, a vehicle makes a fireball and black smoke, and a structure makes concrete dust. All throw chunks that bounce and settle.
- **Wrecks and badly damaged structures burn.**

## Consequences

- **Good:** 60 explosions at once add 4 draw calls (`tests/perf_test.py`).
- **Limit:** 640 puffs. At the limit, the one nearest its end makes room.
- **Cost:** large sprites close to the camera cover many pixels, which is what to look at first if a phone slows down in a fight.
- **Fallback:** if the sheet doesn't load, plain soft balls are drawn, lit the same way.
- **Rule:** effects use `Math.random`, never the simulation's random numbers (ADR 0037).
