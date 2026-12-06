# ADR 0022: The AI attacks in sieges: gather out of tower range, break the guards, then the objective

- **Status:** Accepted, extended by ADR 0028 (scouting, flanking, AI repair) and [ADR 0038](0038-skirmish-setup-and-ai-personalities.md) (a plan per commander: personalities and difficulty)
- **Date:** 2026-12-04
- **Area:** AI

## Context

The roadmap's first v0.4 item asked for AI-vs-AI matches to end in 10–25 minutes. The old commander sent each wave squad straight at the nearest enemy structure. Squads arrived one at a time, towers picked them off, and a side that was clearly winning could take 20 more minutes to finish.

A fast soak mode ([ADR 0023](0023-fast-soak-runs.md)) made it possible to measure this properly. Twelve matches of the 0.3.1 AI gave a median of 21 minutes, but a range of 7:46 to 37:53, with 7 of 12 on target. The earlier figure of 36–45 minutes came from only four runs, and v0.3 had since changed aim and line-of-sight heights.

Logging siege events and freezing stuck matches found four separate causes:

1. Waves trickled in, and reinforcements walked across the map alone into massed defenders.
2. Attack-move halted on any target in range, so rifle squads stopped to plink at a refinery with 8% damage while the wave moved on.
3. A unit with an attack order whose path failed four times never planned a new path. Tanks sat still with an order they couldn't carry out.
4. Broken squads and damaged tanks never recovered. They filled the population cap at home, so a dominant AI ran out of units it could send.

## Decision

The commander runs at most one **siege** at a time, in `ai.js` `military()`:

- **Objective:** the enemy HQ, barracks or factory guarded by the fewest tower guns, then the nearest.
- **Gather:** squads move to a rally point 12 m outside every enemy tower's range. The assault starts when 75% have arrived, or after 45 s plus the travel time. Squads trained while the wave gathers join it; squads trained during the assault wait for the next wave.
- **Assault:** towers guarding the objective fall first, then the objective, then the next objective. Tanks and AT teams get attack orders; rifle squads attack-move to the target a few seconds later.
- **Break off:**
  - A squad under 30% strength leaves the wave.
  - The wave pulls back below 35% of its starting power, or after 60 s without hurting the target or getting closer.
  - At home, broken infantry squads of the same type merge into full ones, and damaged vehicles repair at the factory and rejoin at 75% health.
- **Dominance:** with 1.6× the enemy's army power, it launches as soon as 60% of its army is home, and stops building extra towers.

Two engine changes, which also affect the player's units:

- **Attack-move:** stops for enemy units, and for structures only with a weapon that does at least half damage to them (rockets, cannons). Rifles shoot structures in passing.
- **Attack paths:** a leader whose attack path fails replans after 3 s.

Vehicles within 25 m of their own factory repair 2.5% of health per second for free. This is the vehicle half of the roadmap's repair item.

All numbers live in `AI` and `ECON` in `config.js` and are generated into GAME_DESIGN.md.

## Consequences

- **Good:**
  - 34 of 36 fast soak matches finished in 10–25 minutes (median 16.6); before, it was 7 of 12. The two outliers (32:28 and 39:00) were close or tower-heavy games, not deadlocks.
  - Wins split evenly between the identical AIs.
  - A human facing the AI sees it mass and wait out of range before attacking: readable, and something to counter.
- **Cost:**
  - The AI is omniscient about structures: it knows every tower without scouting. That was already true of the old waves.
  - More AI state per team (`S.siege`), and squad merging rewrites unit membership, which nothing else in the game does.
  - The attack-move change alters player behaviour: rifle squads no longer stop at the first building.
  - Vehicle repair is free for now; the structure repair toggle will cost credits.

## Alternatives considered

- **More number tuning** (tower damage, wave sizes): run 4 of the 0.2.2 balance pass made pacing worse, and the causes above aren't numeric.
- **Tower upkeep or weaker level-2 towers:** kept in reserve; not needed once the AI attacks properly.
- **Reinforcing a running assault:** tried; it recreated the trickle and produced 55–74 minute matches.
- **A progress test that counted defenders killed:** tried; a defender that keeps respawning made sieges look productive forever.

## Related

- [ADR 0010](0010-ai-commander.md): the scripted commander this extends
- [ADR 0017](0017-testing-strategy.md): AI-vs-AI as the test harness
- [ADR 0023](0023-fast-soak-runs.md): fast soak runs used to measure it
