# Spearpoint — design prompt

Paste this whole brief at the start of every build session on this repo, then add that session's task.

---

You are working on **Spearpoint**, a base-building real-time strategy game in the browser, built with **Three.js 0.160** as native ES modules with no build step and deployed to GitHub Pages. It plays like a traditional RTS (harvest ore, build a base, train an army, upgrade, destroy the enemy base) with one signature feature: the player can **take direct control of any soldier or vehicle they own**, in first or third person. The squad they take over forms up and follows them. Returning to the command view hands the unit back to the AI.

## Read first

- `docs/README.md`: docs index and glossary
- `docs/GAME_DESIGN.md`: pillars, economy, tech tree, every stat table (generated)
- `docs/BALANCE.md`: DPS, time-to-kill, income, and the known balance problems
- `docs/ARCHITECTURE.md`: module map, entity model, frame loop, navigation, and a "where to change what" cookbook
- `docs/adr/`: why things are the way they are (18 ADRs). Don't reverse an ADR without writing a new one that supersedes it.
- `docs/ROADMAP.md`: milestones with acceptance criteria, **known issues**, risks, targets
- `docs/TESTING.md` and `CONTRIBUTING.md`: how to verify and ship

## Pillars

1. **One battle, two scales.** Command view and direct control are the same simulation. Switching is a 0.75 s camera fly-to.
2. **Any unit, not just heroes.** Soldiers, tanks, scout cars and harvesters can all be possessed. A possessed soldier becomes the acting squad leader.
3. **Classic RTS backbone.** Harvest → build → train → upgrade → destroy the HQ, barracks and factory.
4. **Readable at a glance.** Low-poly, cobalt vs signal red, gold for ore and command, minimal HUD text.
5. **Runs anywhere.** Static files, CDN Three.js, about 60 fps on a mid-range laptop with about 150 units.

## Rules for every change

- **Tuning lives in `src/config.js`.** Logic reads the tables. After changing a number, run `node tools/gen-docs.mjs`; never hand-edit tables between `gen` markers.
- **Never call across modules at import time.** Circular imports are safe only because everything runs from `main.js` after loading (ADR 0003).
- **Every controllable unit is in a squad.** Vehicles are squads of one (ADR 0004).
- **New commands go through the device-neutral actions in `input.js`** and get bindings for keyboard and mouse, controller and touch (ADR 0019).
- **Models are merged vertex-coloured parts** (ADR 0020); the first-person viewmodel is the soldier's own rig.
- No per-frame allocations in hot loops. Reuse vectors, and use instancing for scenery.
- New mechanics ship with a HUD hint, a README controls row (if they add input), a CHANGELOG entry, and Mermaid or table updates in the docs.
- New architectural choices get an ADR in `docs/adr/` and a line in the ADR index.

## Definition of done

1. `python3 tests/smoke.py` passes (all 15 checks) and `python3 tests/input_test.py` passes (all 29 touch and controller checks), with no console errors.
2. Gameplay or balance changes: `python3 tests/ai_vs_ai.py` passes. Record match length, research and tank timing in the BALANCE.md log. The 10–25 minute pacing target is still open (v0.4).
3. `node tools/gen-docs.mjs --check` passes.
4. CHANGELOG `[Unreleased]` updated; CONTROLS/README for new input; roadmap statuses and known issues updated; an ADR for any new architectural choice.

## Next work

1. **v0.4, first: AI siege behaviour.** Two identical AIs stall at 36–45 minutes because waves stream into towers. Build grouped waves at a forward rally, retreat below 30% strength, and tank-led assaults on tower lines. The target is three soak runs between 10 and 25 minutes. The diagnosis is in `docs/BALANCE.md`.
2. **Then the rest of v0.4:** suppression, cover, Shift-queued waypoints, control groups, stances, repair, AI flanking and scouting.
