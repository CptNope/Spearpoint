# Contributing to Spearpoint

Spearpoint is a static site with no build step. If you can run a static server and Python, you can work on it.

## Workflow

```mermaid
gitGraph
    commit id: "main"
    branch feature/suppression
    checkout feature/suppression
    commit id: "config + logic"
    commit id: "gen-docs + CHANGELOG"
    commit id: "ADR if needed"
    checkout main
    merge feature/suppression id: "PR merged → Pages deploys"
```

1. **Branch** from `main`: `feature/<thing>`, `fix/<thing>`, `balance/<thing>` or `docs/<thing>`.
2. **Read** the docs for the area you're touching: [GAME_DESIGN](docs/GAME_DESIGN.md), [ARCHITECTURE](docs/ARCHITECTURE.md) and the relevant [ADRs](docs/adr/README.md).
3. **Change**:
   - Numbers go in `src/config.js` only ([ADR 0009](docs/adr/0009-data-driven-tuning.md)).
   - No cross-module calls at import time ([ADR 0003](docs/adr/0003-es-modules-without-bundler.md)).
   - Every controllable unit belongs to a squad ([ADR 0004](docs/adr/0004-squads-as-universal-control-group.md)).
   - Randomness that can change a match uses `R()` / `rr()` from `src/rng.js`; visual randomness uses `Math.random`. Drawing code never writes simulation state ([ADR 0037](docs/adr/0037-fixed-timestep-and-seeded-simulation.md)).
4. **Regenerate the docs**: `node tools/gen-docs.mjs` (Node 22 or later).
5. **Test**: `python3 tests/smoke.py`, and for gameplay or balance changes also `python3 tests/ai_vs_ai.py` ([TESTING](docs/TESTING.md)).
6. **Document**: a CHANGELOG entry under `[Unreleased]`; new input in [CONTROLS](docs/CONTROLS.md) and the README; a new architectural choice gets an ADR from the [template](docs/adr/0000-template.md); roadmap status updated.
7. **Open a PR.** It merges into `main`, and GitHub Pages serves `main`.

## Running locally

```bash
npx serve .            # or: python3 -m http.server 8000
```

`file://` won't work because browsers block ES modules there. Add `?speed=8` to fast-forward, or `?auto=1` to watch AI vs AI.

**Changing a shipped map:** open it in the map editor (`editor.html?map=river`), edit it, then **Export → Game file**. Replace `src/maps/river.js` with the download and run `python3 tests/maps_test.py` and `python3 tests/editor_test.py`. Keep the map check clear of errors and warnings, and keep mirroring on, so the map stays fair (ADR 0050, 0051).

## Definition of done

- [ ] No console errors on load or in play
- [ ] Every module parses: `for f in src/*.js; do cp $f /tmp/c.mjs && node --check /tmp/c.mjs || echo $f; done`. Copy to `.mjs` first: without a package.json, `node --check` on a plain `.js` file can exit 0 on a syntax error. CI does the same
- [ ] `node tools/gen-docs.mjs --check` passes
- [ ] `python3 tests/smoke.py`, `tests/orders_test.py`, `tests/input_test.py` and `tests/determinism_test.py` pass
- [ ] `tests/smoke.py` passes; gameplay changes also pass `tests/ai_vs_ai.py`
- [ ] Command view, third person and first person still work for a soldier, a tank and a harvester
- [ ] CHANGELOG, CONTROLS, README, roadmap and ADRs updated where relevant

## Commit messages

Imperative and specific: `Add suppression meter to infantry`, `Balance: AT rocket interval 3.4 → 5 s`. Put the reason in the body when it isn't obvious.
