# ADR 0028: The AI scouts before it attacks, sometimes flanks, and repairs between waves

- **Status:** Accepted
- **Date:** 2026-12-05
- **Area:** AI

## Context

Three v0.4 roadmap items remained:
- **AI scouting:** the AI "knew" where every enemy structure was. Its sieges even planned rally points around towers it had never seen (known issue #27).
- **AI flanking:** waves always came in along one line.
- **Repair:** a repair toggle on structures that costs credits per health point. Vehicle repair was already done (ADR 0022).

## Decision

- **Spotting memory:** every structure records which side has seen it (`b.spotted[team]`). Spotting runs for both sides: units see 65 m and structures 50 m. The AI's objective, rally points and guard-tower lists use only spotted structures. Towers it hasn't seen are discovered as the wave approaches, and targeting updates each tick.
- **Scouting:**
  - Until an enemy HQ, barracks or factory is spotted, one squad scouts, and waves hold.
  - The first rifle squad goes out at once. A scout car replaces it as soon as the factory can build one, which the AI does once.
  - The scout visits the mirror of the AI's own HQ, then the mirrors of its other structures, then the capture points. On a mirrored map that's the right first guess, as it would be for a human.
- **Flanking:**
  - 40% of waves with 4 or more squads split into two prongs. Heavy units are dealt out first, so each prong gets tanks and rockets.
  - The second prong rallies on an approach swung 40° round the objective, still outside known tower range.
  - Each prong targets the guard tower nearest its own rally, then both converge on the objective.
  - The wave assaults when 75% of all squads are at their rallies; stall and break-off rules count both prongs.
- **Structure repair:**
  - A toggle on the command card: 2% of health per second, 0.25 credits per health point.
  - It stops when full and pauses without credits. The button states the rate and the cost of a full repair (`repairEffects` in `effects.js`, ADR 0027).
- **AI repair:** the AI repairs structures below 75% with no enemy within 70 m, when it has 600 credits beyond its build-order savings, and turns repair off when an enemy comes close. It rebuilds between waves but can't outlast a siege by paying.

## Consequences

- **Good:**
  - The AI no longer cheats on knowledge.
  - Waves are less predictable.
  - Repair gives credits a use in long games and lets a defender recover.
  - Pacing held: 92 of 96 AI-vs-AI matches in 10–25 min (median 16.3).
- **Cost:**
  - The scout's first guess is always right on this map, so the AI never really searches (known issue #41); more maps will test it.
  - Blue won 55 of 96. That's within chance, and individual batches of 12 swung from 4 to 11.
  - Two prongs can each be smaller than the defence, so some split waves break early. That's a real trade-off and part of why flanking is only 40%.

## Alternatives considered

- **Grid fog of war for the AI:** planned for v0.5 with artillery. Remembering spotted structures is enough for targeting now.
- **Flanking every time, or by army size only:** predictable again; random at 40% keeps the defender guessing.
- **The AI repairing under fire:** not tried. It would turn sieges into a credit contest and stretch matches, against the pacing goal.

## Related

- [ADR 0022](0022-ai-siege.md): sieges, which this extends
- [ADR 0027](0027-effects-from-config.md): the exact text for the repair button
