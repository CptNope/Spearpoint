# ADR 0027: Upgrade and research text is worked out from config, not written by hand

- **Status:** Accepted
- **Date:** 2026-12-04
- **Area:** UI

## Context

Jeremy asked for upgrades to tell players exactly what they do. The command card had one hand-written phrase per structure type:

- Gun and cannon towers always said "+40% damage, +12% range, +50% health". That's only true going to level 2; the step to level 3 is different.
- Production buildings always said "+25% production speed", which is also only right for the first step.
- The HQ said "wider build area" with no number.
- The 25% repair that every upgrade gives was mentioned nowhere on the card.
- Research descriptions were strings in config, while the multipliers they described (1.2, 1.25) were typed again in entities.js and sim.js. Nothing kept them in step.

## Decision

- **One module:** `src/effects.js` turns config into effect lines.
  - `upgradeEffects(type, level, research)` covers health, damage per round or per shell, range, each item's build time, credits per harvester load (including ore processing if researched), build radius, unlocks, and the repair.
  - `researchEffects(key)` covers the headline change and every unit it touches.
  - It imports only config.js, so the docs generator can use it too.
- **Research multipliers** live in config as `RESEARCH.x.mult` and the game reads them there. The hand-written `desc` strings are gone. The upgrade repair is `UPGRADE.repair`.
- **The command card** shows each upgrade and research as a full-width button:
  - cost and time;
  - the changing values on one wrapped line, new value in bold;
  - then unlocks and the repair.
- **GAME_DESIGN.md:** a new generated table lists every upgrade step with the same text, and the research table gains an "Exactly" column.

## Consequences

- **Good:**
  - Change a number in config and the button and the docs both follow; there's no second copy to forget.
  - Players can compare an upgrade with a research directly.
- **Cost:**
  - Long cards: the armory's needs scrolling on a phone (known issue #37).
  - Effects that aren't a simple multiplier need a case in effects.js, so a new kind of upgrade means code there as well as in the rules.

## Alternatives considered

- **Fix the hand-written strings:** quick, but they would drift again the next time a number changes.
- **Tooltips only:** hover doesn't exist on touch, and the card is where players decide.

## Related

- [ADR 0009](0009-data-driven-tuning.md): config as the single source of tuning
- [ADR 0018](0018-generated-stat-tables.md): the generated docs tables this feeds
