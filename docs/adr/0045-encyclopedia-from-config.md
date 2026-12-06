# ADR 0045: An in-game encyclopedia worked out from config.js

- **Status:** Accepted
- **Date:** 2026-12-06
- **Area:** UI, Docs
- **Builds on:** [ADR 0018](0018-generated-stat-tables.md) (generated stat tables) and [ADR 0027](0027-effects-from-config.md) (effect text from config)

## Context

The second v1.0 item is an in-game encyclopedia. Players couldn't see in the game what a unit costs, what it's good against, what an upgrade does or how power and suppression work. The command card shows some of it for what's selected, and the docs show all of it, but only on GitHub.

The risk with any reference is drift: balance changes every few rounds, and hand-written numbers go stale. The docs already avoid this. Their stat tables are generated from `config.js` (ADR 0018), and upgrade and research text is worked out from config by `effects.js` (ADR 0027).

## Decision

### Content

`src/codex.js` builds 31 entries in four tabs:

- **Units:** 3 squads and 5 vehicles.
- **Structures:** the headquarters and the 9 buildable structures.
- **Research:** the 4 armory items.
- **How it works:** 9 rules: winning, credits and ore, capture points, power, suppression and cover, fog and sight, upgrades and repair, building, and taking control.

### Where the numbers come from

Every number is worked out from `config.js` when the page loads. That includes costs, times, health by level, power, sight, ranges, requirements, the soldiers in a squad, what each upgrade level changes, what each research changes, and the numbers inside the rule text.

The only hand-written parts are the descriptions of what each thing is for (`ABOUT`) and the rule paragraphs, which take their numbers from config through template strings.

### Firepower

Each armed entry shows damage per second against infantry, vehicles and structures as bars.

- **The maths:** the same as the balance tables: average sustained damage at half range against a target standing still, reloads included. The functions `hitChance`, `dps`, `squadDps` and `squadHp` moved from `tools/gen-docs.mjs` to `effects.js`, so the game and the docs share one copy.
- **The bars:** each is scaled to the strongest entry against that kind of target, so a full bar means "the best there is".

### Opening it

- **From the menus:** an **Encyclopedia** button on the start screen and in the pause panel.
- **From the command card:** a **?** in the card's header opens the entry for the selected squad, vehicle or structure, friendly or enemy. It pauses the match while it's open and resumes when it's closed.

### Moving around

- **Mouse and touch:** tabs and entries are buttons.
- **Keyboard:** the arrow keys move through entries (up, down) and tabs (left, right); Page Up and Page Down scroll; Esc or P closes.
- **Controller:** the d-pad moves through entries and tabs, the right stick scrolls, and B or Start closes.
- **Phones:** on a narrow or short screen the entry list becomes a wrapped row above the detail.

### No new key binding

The encyclopedia has no key binding of its own. Bindings are a fixed, tested set (ADR 0036, ADR 0040), and the **?** on the command card covers the case of wanting to look something up mid-match.

## Consequences

- **No drift:** a balance change shows up in the encyclopedia with no other edit. `tests/codex_test.py` checks every cost, every vehicle's health and the requirements against config.
- **Descriptions are prose:** a change to what a unit is for still needs its `ABOUT` line edited.
- **New content gets an entry automatically:** a new squad, vehicle, structure or research appears with its numbers. Its description has to be added, or the test fails because the entry is too thin.
- **Text only:** no 3D model previews. Infantry are drawn by instancing (ADR 0034), so a separate preview renderer would need its own path. That's a possible later addition.
