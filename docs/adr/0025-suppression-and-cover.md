# ADR 0025: Suppression and cover

- **Status:** Accepted
- **Date:** 2026-12-04
- **Area:** Combat

## Context

The v0.4 Tactics roadmap asked for a suppression meter ("gunners and towers should pin infantry, which rewards flanking") and cover objects ("rocks and sandbags should matter"). Its acceptance criteria:

- Suppressed infantry fire at half rate and move at 60% speed, with a HUD icon.
- A possessed soldier gets a screen-edge effect instead.
- Units within 2 m of cover facing the threat take 35% less hit chance; rocks around points count.

## Decision

- **Suppression:**
  - Every round that lands, hit or miss, adds suppression to enemy infantry within 2.5 m. Blasts reach twice their splash radius.
  - The amount per weapon is `WEAPONS[x].sup`: 5% for a rifle round, 8% for a light machine gun, 35–40% for a rocket or shell.
  - It fades 35% per second, starting 1.2 s after the last round.
- **Pinned** (at 50%, AI-controlled infantry only):
  - Fires at half rate and moves at 60% speed.
  - Heads for the nearest rock or sandbag within 7 m, on the far side from whoever is shooting.
  - Shows amber chevrons beside its health bar; its squad reads "Pinned down" once half the squad is pinned.
- **Your soldier:** the screen edges darken with your suppression level. You are never slowed.
- **Cover:**
  - A rock or sandbag within 2 m, within about 65° of the line to the shooter, cuts AI hit chance by 35%.
  - Trees and buildings don't count.
  - Player shots need no rule: sandbags are low obstacles that block rays physically and don't block sight.
- **Sandbags:** obstacles of kind `sandbag`. Two arcs at each capture point, one facing each base, plus three mirrored pairs in the field.
- All numbers live in `COMBAT` and `WEAPONS` in `config.js` and are generated into GAME_DESIGN.md.

## Consequences

- **Good:**
  - Machine guns and towers now control space.
  - Pinned squads visibly dive for cover, which makes flanking and cannons worthwhile.
- **Cost:**
  - Towers became stronger against infantry-only attacks. An AI that never saved for a tank could fail for over an hour, so the AI now saves for tanks sooner (BALANCE.md).
  - Matches got a little more variable until the other fixes landed.
  - The DPS tables assume no cover or suppression.

## Alternatives considered

- **Suppression only from direct hits:** misses are what pin troops in real fire, and the AI misses a lot.
- **Penalties for the player too:** the roadmap rules it out; losing control of your own soldier feels bad, so the screen-edge effect carries the information instead.
- **Cover from any obstacle:** trees are too thin, and buildings are already handled by line of sight.

## Related

- [ADR 0016](0016-asymmetric-combat.md): AI shots roll to hit, player shots are rays
- [ADR 0022](0022-ai-siege.md): sieges, which had to cope with pinned waves
