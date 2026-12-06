# ADR 0044: Save and load: a whole-match snapshot that carries on exactly

- **Status:** Accepted
- **Date:** 2026-12-06
- **Area:** Simulation, UI
- **Builds on:** [ADR 0037](0037-fixed-timestep-and-seeded-simulation.md) (fixed timestep and seeded simulation)

## Context

Save and load is the first v1.0 item. A match runs 15–25 minutes, and on a phone or a lunch break that's often longer than a sitting.

There were two ways to do it:

- **Replay:** keep the seed and every input, and replay them on load. The save would be tiny, but loading a 20-minute match means simulating 20 minutes, and any change to the game breaks every old save silently.
- **Snapshot:** write the whole world down and rebuild it. Saves are larger, but loading is instant.

The fixed 30 Hz tick and the seeded generator (ADR 0037) make a snapshot exact: if every piece of state is written down, including the generator's state and the simulation's own timers, the loaded match has to play out exactly as the original would have.

## Decision

### What's saved

A save is a JSON snapshot of the whole match (`src/save.js`):

- **The world:** every unit, including APC passengers and the soldier you're driving; squads with their orders, queues, stances and selection; structures with their build progress, queues, upgrades and rally points; shells in flight.
- **The players:** credits, power, research and the match stats; control groups.
- **The map state:** ore left in each field, capture points (owner, progress), and both sides' fog (what's in sight and what's been explored).
- **The AI:** each commander's state (waves, siege, scouting). Its plan is rebuilt from the skirmish setup, which the save also records (map, 1v1 or 1v2, difficulty, commander).
- **The machinery:** the tick and game time, id counters, the simulation's timers (spotting, ore regrowth, repair), and the random generator's state.

### How it's encoded

Entities refer to each other: a unit to its squad and target, an APC to its cargo, a siege to its objective. So the encoding is generic:

- **References:** units, squads, structures, ore fields and capture points are written as ids (`$u`, `$s`, `$b`, `$o`, `$p`).
- **Config:** a unit's weapon or a structure's type is written as its key (`WEAPONS/rifle`), so a save refers to the current tables.
- **Other values:** Vector3s as arrays; Infinity and NaN marked; the fog's typed arrays as base64.
- **Drawing state is left out:** meshes, rings, flags and obstacles are rebuilt on load.

A save is 130–460 KB depending on how far the match has gone, well inside the browser's storage limit for four slots.

### How loading works

Loading reloads the page with `?load=slot` (and the save's map and mode, since the map is fixed when the page loads, ADR 0039). The world is built for that map without the starting bases, and the snapshot is put back: structures first (so obstacles and gates are in place), then squads, units, shells, the players and the rest.

Afterwards the address is tidied, so a refresh doesn't reload the save. The save's map and mode become the remembered setup, so **Play again** and the start screen match the loaded game.

### Slots and menus

- **Three slots plus an autosave**, in localStorage.
- **Pause panel:** each slot shows its map, mode, difficulty, game time and when it was saved, with **Save** and, if filled, **Load**.
- **Start screen:** lists the saved games with **Load**, and a **Continue** button loads the most recent one.
- **Autosave:** every 3 minutes of game time into the autosave slot (not in AI-vs-AI runs).
- **Errors:** a save the browser refuses (storage full or disabled) says so instead of failing silently.

### Versions

A save carries a format version. A save from another version isn't offered. The format version changes whenever the saved state changes shape.

A save from the same format but an older build loads with the current config tables. That's intended: balance changes apply to games in progress.

## Consequences

- **Exact continuation:** a loaded game carries on tick for tick as the original would have. This is tested on the valley 1v1 and the river 1v2 (`tests/save_test.py`), and was probed on all three maps up to 10 minutes in.
- **New state has to be saved:** a new piece of simulation state that lives outside units, squads, structures and `G` (like a module-level timer) has to be added to the snapshot, or loaded games drift. The save test catches this: it compares a loaded game with the original.
- **Saves don't travel:** saves are per browser and per device. Export and import as a file is a possible later step.
- **Replays remain open:** a replay system (seed plus inputs, ADR 0037) is still possible later and could start from a snapshot.
