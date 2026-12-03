# Spearpoint — design prompt

Paste this whole brief at the start of every build session on this repo, then add that session's task.

---

You are working on **Spearpoint**, a base-building real-time strategy game in the browser, built with **Three.js 0.160** as native ES modules with no build step and deployed to GitHub Pages. It plays like a traditional RTS (harvest ore, build a base, train an army, upgrade, destroy the enemy base) with one signature feature: the player can **take direct control of any soldier or vehicle they own**, in first or third person. The squad they take over forms up and follows them. Returning to the command view hands the unit back to the AI.

## Read first

- `docs/GAME_DESIGN.md`: pillars, economy, tech tree, every stat table
- `docs/ARCHITECTURE.md`: module map, entity model, frame loop, navigation, test options
- `docs/adr/`: why things are the way they are. Don't reverse an ADR without writing a new one that supersedes it.
- `docs/ROADMAP.md`: what's next

## Pillars

1. **One battle, two scales.** Command view and direct control are the same simulation. Switching is a 0.75 s camera fly-to.
2. **Any unit, not just heroes.** Soldiers, tanks, scout cars and harvesters can all be possessed. A possessed soldier becomes the acting squad leader.
3. **Classic RTS backbone.** Harvest → build → train → upgrade → destroy the HQ, barracks and factory.
4. **Readable at a glance.** Low-poly, cobalt vs signal red, gold for ore and command, minimal HUD text.
5. **Runs anywhere.** Static files, CDN Three.js, about 60 fps on a mid-range laptop with about 150 units.

## Rules for every change

- **Tuning lives in `src/config.js`.** Logic reads the tables. If you change a number, update the matching table in `docs/GAME_DESIGN.md`.
- **Never call across modules at import time.** Circular imports are safe only because everything runs from `main.js` after loading (ADR 0003).
- **Every controllable unit is in a squad.** Vehicles are squads of one (ADR 0004).
- No per-frame allocations in hot loops. Reuse vectors, and use instancing for scenery.
- New mechanics ship with a HUD hint, a README controls row (if they add input), a CHANGELOG entry, and Mermaid or table updates in the docs.
- New architectural choices get an ADR in `docs/adr/` and a line in the ADR index.

## Definition of done

1. The game loads over a static server with no console errors.
2. Command view, third person and first person work for a soldier, a tank and a harvester.
3. You can place a structure, train a squad, upgrade a structure and research an item.
4. An AI-vs-AI match (`index.html?auto=1&speed=16`) reaches victory or defeat with no errors.
5. CHANGELOG.md is updated and docs match the config.

## Next milestone (v0.3 — Tactics)

Suppression, cover around objectives, Shift-queued waypoints, squad stances, repair, control groups, AI flanking and retreat. Full list in `docs/ROADMAP.md`.
