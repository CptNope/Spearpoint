# ADR 0038: Skirmish setup, AI personalities and difficulty

- **Status:** Accepted, extended by [ADR 0039](0039-maps-river-and-pass.md) (map choice) and [ADR 0042](0042-one-versus-two.md) (1v2) · Amended by [ADR 0048](0048-personality-tactics.md) (a tactic for each personality)
- **Date:** 2026-12-06
- **Area:** AI, game flow
- **Extends:** [ADR 0022](0022-ai-siege.md) (the siege commander now reads its plan per side)

## Context

- **No choices:** every match was the same: one opponent, one difficulty (a 10% fire handicap), 2,000 credits. Changing any of it meant editing `config.js`.
- **The roadmap:** v0.7 asks for a skirmish setup screen (map, credits, difficulty, 1v2) and AI personalities (turtle, rusher, tech).
- **1v2 is a bigger job:** fog, nav clearance maps, defeat checks and start positions all assume two teams. The one map has two bases.

## Decision

### Setup

- **Where:** a Skirmish panel on the start screen with three rows of choices, each with a one-line explanation of the current pick:
  - **Difficulty:** Easy, Normal, Hard, Brutal.
  - **Enemy commander:** Balanced, Turtle, Rusher, Tech, Random.
  - **Starting credits:** Standard 2,000, Rich 5,000, Very rich 10,000.
- **Kept:** the choice is saved in the browser (`spearpoint.skirmish.v1`), separately from Settings, so Restore defaults doesn't touch it.
- **Fixed at Deploy:** the choice is applied when you deploy (`startMatch`). Random picks from the seeded generator, so a seeded match picks the same commander; the end screen names who you fought.
- **URL overrides** for tests and soak runs: `?diff=`, `?ai=`, `?credits=`, and per side `?ai0=`, `?ai1=`, `?diff0=`, `?diff1=`. Your own side is Balanced/Normal unless the URL says otherwise (it only matters with `?auto=1`).
- **Not yet:** map choice and 1v2 come with the new maps (a third start position needs a map built for it).

### Personalities

- **A plan, not new rules:** a personality is a set of overrides on `AI` in `config.js`: build order, first wave, wave size and interval, infantry cap, tank mix, when it feels dominant.
- **Per commander:** each commander builds its plan once (`aiParams`), and `ai.js` reads `A.` (its own plan) where it used to read `AI.`.
- **The four:**

| | Opening | Attacks | Army |
|---|---|---|---|
| **Balanced** | Factory, gun tower, factory upgrade, cannon tower | First wave at 5:00, 3 squads, growing | Standard |
| **Turtle** | Upgraded towers, armour research | First wave at 7:00, 5 squads, up to 10 | More tanks; waits for 2× the enemy's strength to launch early |
| **Rusher** | Barracks upgrade and infantry weapons early, a second barracks | First wave at 4:30, 2 squads, every 75 s | Up to 8 infantry squads, few tanks |
| **Tech** | Armory, vehicle armour and infantry weapons research early | First wave at 6:00 | One tank per infantry squad, at most 5 squads |

### Difficulty

| | Thinks every | Waves | Fire against you | Income |
|---|---:|---:|---:|---:|
| **Easy** | 3 s | 30% later | 1.35× slower | 75% |
| **Normal** | 2 s | as planned | 1.1× slower (the old handicap) | 100% |
| **Hard** | 1.5 s | 10% sooner | full rate | 120% |
| **Brutal** | 1 s | 20% sooner | 5% faster | 145% |

- **Visible:** the hint on each choice says what it does.
- **The income bonus is an advantage, not more skill.** That's the usual RTS approach, and it's stated in the hint rather than hidden.
- **Not in AI-vs-AI:** the fire handicap only applies against a human (unchanged from before), so soak matches compare like with like.

## Consequences

- **Measured:** AI-vs-AI soaks, 12–16 matches each, from red's side. The personalities were tuned until they were roughly even:

| Matchup (blue v red) | Red wins | Median | On target |
|---|---:|---:|---:|
| Balanced v Balanced | 4 of 12 | 15.4 | 12 of 12 |
| Balanced v Turtle | 6 of 11 | 14.6 | 11 of 11 |
| Balanced v Tech | 5 of 10 | 14.3 | 9 of 10 |
| Balanced v Rusher | 10 of 16 | 13.8 | 16 of 16 |
| Turtle v Rusher | 4 of 10 | 16.9 | 8 of 10 |

- **Before the final change:** Turtle v Rusher was measured before the Rusher's barracks upgrade moved later, so today's Rusher should do slightly worse against the Turtle.

- **Difficulty orders cleanly** against a Normal opponent:

| Red's difficulty | Red wins (of 12) | Median |
|---|---:|---:|
| Easy | 1 | 11.8 |
| Hard | 12 | 12.4 |
| Brutal | 11 | 9.8 |

- **What tuning found:**
  - **Towers are poor value for the AI.** The first personality drafts that spent most on towers lost every game to the ones that didn't (Turtle 0–12 against both Rusher and Tech). A gun tower costs 450 for about 47 damage per second against infantry; a 350-credit rifle squad deals about 150 and moves. AI sieges also rally outside tower range and target factories and barracks.
  - **What changed instead:** game balance wasn't touched. The personalities were tuned so every plan keeps some towers.
  - **Still open:** whether towers need a buff for human players too (known issue #56).
- **Guarded:** `tests/skirmish_test.py`, 14 checks. It covers:
  - **The panel:** its rows and defaults, selection, the hints, and the choice kept after a reload.
  - **Applied at Deploy:** credits applied to both sides; the plan from personality and difficulty; fire and income factors; a Hard enemy earning 360 for a 300 load.
  - **Random:** it picks one of the four, kept hidden, and the end screen reveals it.
- **Costs:**
  - The Rusher is still a little ahead of Balanced.
  - Brutal games are short: 7 of 12 under 10 minutes against a Normal AI. That's intended, but Brutal isn't a pacing benchmark.
- **Related:** [ADR 0022](0022-ai-siege.md), [ADR 0037](0037-fixed-timestep-and-seeded-simulation.md).
