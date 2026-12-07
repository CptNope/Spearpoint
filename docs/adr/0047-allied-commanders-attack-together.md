# ADR 0047: Allied AI commanders attack together

- **Status:** Accepted
- **Date:** 2026-12-06
- **Area:** AI
- **Amends:** [ADR 0042](0042-one-versus-two.md) (1v2: three teams on two sides)

## Context

In 1v2 the two enemy commanders shared sight, gates and capture points (ADR 0042), but each planned its own attacks. Joint attacks happened only by chance.

A baseline of 12 AI-vs-AI 1v2 matches on the Valley had 78 enemy assaults. Only 41% started within a minute of the other enemy's, and no two were planned together. Two enemies who attack separately are easier to beat one after the other, and it doesn't look like an alliance.

## Decision

An AI commander now checks whether an allied commander (another AI team on its side) has an attack under way. If one does, it adapts its own wave in three ways (`ai.js`, `allySiege`):

- **The same target:** a wave launched while an ally is attacking takes the ally's objective. Its rally point is worked out from its own base, so the two waves arrive from different directions.
- **Joining early:** if the ally's wave is still gathering, the commander may launch a wave half its usual size (at least two squads), up to 54 s before its own next wave is due, to join in.
- **Going in together:** each wave holds at its rally point until the other is ready as well. A wave is ready when 75% of it has arrived or its gather time is up. It waits at most 30 s past its own gather time.

The partner is stored as a team number, not a reference to the other siege, so saved games stay free of cycles (ADR 0044).

In 1v1 a commander has no allies, and nothing changes.

## Consequences

**Results:**

| Map (1v2, AI-vs-AI) | Joint attacks | Blue lost | Median length | Range |
|---|---|---|---|---|
| Valley, before (12 matches) | 41% | 7 of 12 | 19.7 min | 14.7–37.7 |
| Valley, after (12 matches) | 85% | 7 of 12 | 20.7 min | 11.6–27.8 |
| River, after (8 matches) | 95% | 6 of 8 | 12.6 min | — |
| Pass, after (8 matches) | 97% | 5 of 8 | 15.1 min | — |

- **Difficulty is unchanged:** coordinating didn't make the enemies stronger. Joining waves are smaller, which offsets the benefit of arriving together. 1v2 keeps its 55% income (ADR 0042), and a player should still try it on Normal (#62).
- **The visible change:** attacks come from two sides at once on one target, so a player has to split their defence.
- **The test:** `tests/versus_test.py` checks that both commanders launch joint attacks in a 12-minute AI-vs-AI 1v2 run.
