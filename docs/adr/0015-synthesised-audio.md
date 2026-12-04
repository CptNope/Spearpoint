# ADR 0015: Synthesised WebAudio instead of sound files

- **Status:** Accepted, amended by [ADR 0021](0021-weapon-feel.md)
- **Date:** 2026-12-03
- **Area:** Audio

## Context

Gunfire, cannons and explosions need sound with distance falloff. Shipping sound files adds weight and licensing questions.

## Decision

One 0.9 s decaying noise buffer is generated at start. Each sound plays it at a different playback rate (low for cannons and explosions, high for machine guns), through a low-pass filter that darkens with distance and a gain that falls off quadratically. At most 6 sounds start per frame.

## Consequences

- **Good:** No files and no licensing.
- **Good:** Distance cues come for free.
- **Cost:** Everything sounds like the same noise burst, so there's limited character. Layered and sampled audio is on the v0.6 roadmap.
- **Cost:** Browsers require a user gesture first, which the Deploy button provides.

## Alternatives considered

CC0 sound packs: better quality, but they add weight and attribution tracking.

## Related

- [ADR 0011](0011-procedural-low-poly-art.md)
