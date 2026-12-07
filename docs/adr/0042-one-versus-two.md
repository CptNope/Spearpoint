# ADR 0042: 1v2: three teams on two sides

- **Status:** Accepted · Amended by [ADR 0047](0047-allied-commanders-attack-together.md) (the two enemy commanders attack together)
- **Date:** 2026-12-06
- **Area:** Game flow, AI, simulation
- **Extends:** [ADR 0038](0038-skirmish-setup-and-ai-personalities.md) (setup), [ADR 0039](0039-maps-river-and-pass.md) (maps), [ADR 0032](0032-grid-fog-and-artillery.md) (fog)

## Context

- **Two teams, everywhere:** the game assumed two teams throughout:
  - **Friend or foe:** `a.team !== b.team` meant "enemies".
  - **Per-team arrays:** fog grids, nav clearance maps, `spotted` flags, player state and AI states were all indexed 0 and 1.
  - **Fixed layout:** base layout, call signs and colours had exactly two entries.
- **The roadmap:** v0.7 asks for 1v2, you against two AI commanders.

## Decision

### Teams and sides

- **Teams** own things: units, structures, credits, research, an AI commander. There are 2, or 3 in 1v2 (`TEAMS`).
- **Sides** fight: you (team 0) are side 0, and every other team is side 1. `side(t)` and `foe(a, b)` in `config.js` replace every friend-or-foe comparison.
- **Per side:** fog grids, `spotted` flags, nav clearance maps (so gates open for allies) and capture points.
  - **Allies share everything there:** sight, what they've spotted, gates and points.
  - **Allies never shoot each other:** targeting, splash damage, suppression and capture all ask `foe`.
- **Per team:** economy, power, research, production, base layout and the AI commander's plan.

### 1v2

- **Chosen like the map,** at load (`?vs=1v2`, or the setup panel's new *Opponents* row, which reloads). Bases shape the terrain, and the team count sizes the state.
- **Bases:**
  - **Where:** any map gets two enemy bases side by side on its far half, at (−110, 165) and (110, 165). The second gets its own home ore field at (58, 148).
  - **Layout:** each base's refinery goes on the side facing its nearest ore. In 1v1 that's the layout it always had.
- **Commanders:** both use the chosen difficulty and personality; *Random* picks for each separately.
  - **On screen:** they're Red and Magenta, with their own call signs.
  - **End screen:** it names both ("Normal · Turtle and Rusher").
- **Capture points:** a point's income goes to its side, split evenly between the commanders still standing.
- **Winning:** you win when both enemy commanders are beaten; one going down doesn't end the match.
- **An income handicap** keeps two bases from simply doubling the enemy's economy. In 1v2, each enemy's ore is worth 55% (`VS_INCOME`), and the setup panel says so.

## Consequences

- **1v1 is unchanged:** the friend-or-foe rules give the same answers with two teams.
  - **Soak:** 12 of 12 on target, median 16.7.
  - **Tests:** every existing test passes.
- **1v2 tuning:** the income cut was set by AI-vs-AI soaks: one Normal AI (blue) against two allied enemies, on the valley:

| Enemies | Their ore worth | Enemy wins | Median |
|---|---:|---:|---:|
| Normal × 2 | 100% | 12 of 12 | 7.0 |
| Easy × 2 | 75% (Easy) | 12 of 12 | 8.6 |
| Normal × 2 | 70% | 12 of 12 | 10.6 |
| **Normal × 2** | **55%** | **11 of 12** | **14.1** |

- **Where 55% lands:** 1v2 on Normal sits just past 1v1 Hard (12 of 12, median 12.4), which is the intent: a challenge mode.
- **Chokepoint maps favour the lone defender:** on the river it held in 2 of 6 matches, on the pass 3 of 6, and the long games ran 20–40 minutes.
- **Guarded:** `tests/versus_test.py`, 13 checks. It covers:
  - **Setup:** three teams, the base layout, refineries facing their ore, and the alliances.
  - **Allies:** they don't fight each other, but both engage you, and they share sight.
  - **Points and income:** point income is split between them, and the income factor applies only in 1v2.
  - **Winning:** one enemy beaten doesn't end the match; both does, and the end screen names both.
  - **Setup panel:** 1v1 is the default, and the Opponents row reloads into 1v2.
- **Costs:**
  - **No team play:** the two AI commanders don't coordinate. They pick objectives independently, which often means both hit you at once by coincidence, not by plan.
  - **One shape:** only 1v2 exists. The side model allows 2v2 or free-for-all later, but free-for-all would need more than two sides.
  - **Tuned against an AI:** the 1v2 difficulty was calibrated against an AI defender. A human playtest is the real check.
- **Related:** [ADR 0038](0038-skirmish-setup-and-ai-personalities.md), [ADR 0039](0039-maps-river-and-pass.md), [ADR 0041](0041-terrain-sight.md).
