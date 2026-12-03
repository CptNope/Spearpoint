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
- No per-frame allocations in hot loops. Reuse vectors, and use instancing for scenery.
- New mechanics ship with a HUD hint, a README controls row (if they add input), a CHANGELOG entry, and Mermaid or table updates in the docs.
- New architectural choices get an ADR in `docs/adr/` and a line in the ADR index.

## Definition of done

1. `python3 tests/smoke.py` passes (all 12 checks, no console errors).
2. Gameplay or balance changes: `python3 tests/ai_vs_ai.py` passes, ideally 3 runs inside 10–25 minutes of game time.
3. `node tools/gen-docs.mjs --check` passes.
4. CHANGELOG `[Unreleased]` updated; CONTROLS/README for new input; roadmap statuses and known issues updated; an ADR for any new architectural choice.

## Next work

1. **v0.2.x hardening:** the balance pass (AT team vs tank, scout car, AI research and pacing), then the small known-issue fixes. Acceptance criteria are in `docs/ROADMAP.md`.
2. **v0.3 Tactics:** suppression, cover, Shift-queued waypoints, control groups, stances, repair, AI flanking, retreat and scouting.
