# ADR 0064: AT rockets break guard towers

- **Status:** Accepted
- **Date:** 2026-12-25
- **Area:** Gameplay

## Context

Two questions came up together: do matches run too long, and what is infantry supposed to do about a defended base?

**Length.** 72 AI-vs-AI matches on the current game (24 seeds on each map) put 62 inside the 10–25 minute target, with a median of 17.6 minutes and the longest at 34. The long ones look alike: by minute 20 one side has 35 or more infantry, one or two tanks and an empty bank, and faces four or five towers with hardly a soldier behind them. Both sides' ore fields run dry at about minute 14–16, so tanks lost in an attack aren't replaced.

**Infantry.** A rifle does 8% of its damage to a structure. The AT rocket did 60%, cut from 130% in 0.2.2 because AT teams then outclassed the tank and took a headquarters down in 40 seconds. So nothing trained at the barracks could open a base, for the player or the AI.

## Decision

- **A weapon can have a `tower` multiplier**, used against guard towers in place of `bld` (`vsOf` in `entities.js`). Only the AT rocket has one: ×1.5 against towers, still ×0.6 against everything else.
- **One team isn't enough.** Either tower still beats a lone AT team, and two teams together beat either tower. `tests/tower_test.py` holds both.
- **Tanks stay the siege unit.** An AT team still needs about two minutes for a headquarters.
- **Match length is left alone.** It's on target, and nothing tried below improved it.

## Tried for match length, and dropped

36 matches each, seeds 1–12 on every map. The current game had 31 on target there, median 18.1.

| Change | On target | Median | Longest |
|---|---:|---:|---:|
| A bigger wave after each failed one | 27 | 18.3 | 59.1 |
| The side ahead builds more tanks | 27 | 18.9 | 41.6 |
| The side ahead raids refineries and harvesters | 28 | 19.2 | 41.4 |
| Both sides expand to fresh ore when theirs runs low | 29 | 19.0 | 44.2 |
| Only the stronger side expands, with rockets ×1.5 against every structure | 31 | 18.2 | 45.5 |
| Rockets ×1.5 against every structure, and more AT teams when ahead | 31 | 17.0 | 41.2 |
| The same, and up to three artillery when ahead | 27 | 19.7 | unfinished at 60 |

The last-but-one looked like a gain. Narrowed to towers and run on seeds 13–24, which nothing had been tuned on, it had 29 on target against the current game's 31. The rule as shipped, without any change to the AI, had 27 on target on seeds 1–12. **36 matches can't tell a one-minute change from luck**, so a result that small needs fresh seeds before it's believed.

## Consequences

- **Good:** an infantry army has a way in, and two AT teams are worth bringing along with a rifle squad to cover them.
- **Good:** the tables, the encyclopedia and the duel tests all show towers separately.
- **Cost:** towers are a little weaker against a player or commander who brings AT teams. Gun towers and rifle squads are the answer to those.
- **Watch:** AI matches came out no shorter and perhaps slightly longer (56 of 72 on target with the rule in some form, 62 of 72 without). That's within luck, so it's recorded rather than explained.
- **Not solved:** about 1 match in 7 between AI commanders still runs past 25 minutes.
