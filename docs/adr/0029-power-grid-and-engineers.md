# ADR 0029: A power grid slows a base that outgrows it, and engineers capture and repair

- **Status:** Accepted, extended by ADR 0030
- **Date:** 2026-12-05
- **Area:** Game

## Context

Two v0.5 Combined arms items:
- **Power grid:** the roadmap asked for power plants and structures running at 50% speed when power is short, the classic C&C tension. Until now nothing in a base depended on anything else, so there was no reason to raid anything but the win-condition structures.
- **Engineers:** capture enemy structures, and repair friendly ones in the field.

## Decision

- **Supply and draw:**
  - The HQ supplies 50 and a power plant 60, rising to 80 and 100 with upgrades.
  - Other structures draw: refinery 20, barracks 15, factory 25, armory 20, gun tower 10, cannon tower 20.
  - Only finished structures count, so placing a structure never makes you short until it's done.
  - The starting base (HQ, refinery, barracks) draws 35 of 50. The first vehicle factory tips it over, which makes the first power plant an early decision.
- **Short power:** when draw exceeds supply, every structure of that side runs at 50% speed: construction, the production queue (units, upgrades, research) and tower fire. It's one factor (`pl.power.f`), refreshed each tick by `powerTick` from `powerOf()` in `state.js`.
- **Damaged plants:** a power plant below half health gives half its supply. Its coil glows at full output and dims when it doesn't.
- **Telling the player:**
  - A meter under the credits shows used / supplied, red when short, with a toast when you go short and when power is restored.
  - Build-menu buttons show +supply or −draw, in red when building would leave you short.
  - The placement card says how much you'd have spare, or how short you'd be.
  - Upgrade text includes "Power supplied 60 → 80" (`effects.js`, ADR 0027).
- **Engineers:**
  - A two-engineer team from the barracks: 500 credits, no requirement, weak SMG.
  - **Capture:** right-clicking an enemy structure gives a `capture` order. The team walks up and waits until the structure is below 50% health, then one engineer goes inside (it leaves the field without counting as a loss) and the structure changes sides. It keeps its level, its health and its place in the power grids. The old owner gets queued spending back. The HQ can't be captured, so a match can't be won by a single walk-in. Capturing a side's last barracks or factory defeats it, like destroying it.
  - **Repair:** right-clicking your own damaged structure or vehicle gives a `repair` order. Each engineer in reach restores 15 health per second to structures and 8 to vehicles, free. Once the leader arrives, the others leave formation to reach the job.
  - **Idle:** a team with no orders walks to anything damaged within 18 m. Under a stance, that auto-repair keeps the job rather than returning to its post.
- **AI:**
  - Before placing a structure that would leave it short, or whenever it's already short, the AI builds a power plant, behind its HQ when there's room.
  - It trains one engineer team once it has an armory, keeps it out of its army and waves, and uses it to repair structures with no enemy near.
  - It doesn't capture yet.

## Consequences

- **Good:**
  - Power plants are a new raid target: a scout car that halves a plant slows a whole base.
  - Free engineer repair versus credit-costed Repair is a real trade: one needs a squad kept alive and in place, the other needs money.
  - Capturing a weakened structure rewards an assault that breaks a base rather than levelling it.
  - Pacing held: 45 of 48 AI-vs-AI matches in 10–25 min (median 16.9). Blue won 27, within chance.
- **Cost:**
  - **Short matches:** two of 48 matches ended under 10 minutes, the shortest at 8:12. In both, one side lost an early fight and collapsed; neither was short of power. Worth watching in the next batches.
  - **AI capture:** the AI never captures, so a human has a tool the AI doesn't use (known issue #42).
  - **Possessed engineers:** an engineer you control repairs what it stands next to but can't capture (known issue #43).
- **Related:** ADR 0005 (economy), ADR 0010 (AI), ADR 0027 (effects text), ADR 0028 (structure repair).
