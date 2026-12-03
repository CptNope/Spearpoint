# Spearpoint — roadmap

Status key: ✅ shipped · 🔵 in progress · 🟡 next · ⚪ planned · 💭 idea. Sizes: **S** under a session · **M** about one session · **L** several sessions.

## Now / next / later

| Now (v0.2.x) | Next (v0.3 Tactics) | Later (v0.4–v1.0) |
|---|---|---|
| ✅ Docs overhaul, generated stat tables, tests in the repo | 🟡 Suppression and cover | ⚪ APC, artillery, power grid, walls |
| 🟡 Balance pass: AT team vs tank, scout car | 🟡 Waypoint queues, control groups, stances | ⚪ Settings, audio layers, instanced infantry |
| 🟡 Small fixes from the known-issues list | 🟡 Repair, AI flanking and retreat | ⚪ Maps, skirmish setup, difficulty, saves, touch |

```mermaid
timeline
    title Spearpoint milestones
    v0.1 Squad prototype : Command view and possession : Squads follow whoever leads : Capture points and tickets
    v0.2 Base-building RTS : Harvesters and ore : Six structures with three levels : Research : Tanks, scouts, AT teams : Enemy commander AI
    v0.2.x Hardening : Generated docs and tests : Balance pass : Known-issue fixes
    v0.3 Tactics : Suppression and cover : Waypoints and control groups : Stances and repair : Smarter AI
    v0.4 Combined arms : APC transport : Artillery and spotting : Power grid : Walls and gates
    v0.5 Feel and performance : Settings menu : Audio layers : Instanced infantry : Fixed timestep
    v0.6 Content : Two more maps : Skirmish setup : AI personalities and difficulty
    v1.0 Release : Saves : Touch command view : Tutorial mission
```

## Dependencies between milestones

```mermaid
flowchart LR
    BAL[v0.2.x balance pass] --> SUP[v0.3 suppression and cover]
    SUP --> STANCE[v0.3 stances]
    WP[v0.3 waypoints and control groups] --> APC[v0.4 APC]
    FOG[Grid fog of war] --> ART[v0.4 artillery]
    PWR[v0.4 power grid] --> WALL[v0.4 walls and gates]
    INST[v0.5 instanced infantry] --> MAPS[v0.6 bigger maps]
    FIXED[v0.5 fixed timestep] --> SAVE[v1.0 saves and replays]
    FIXED --> MP[💭 co-op multiplayer]
    SET[v0.5 settings] --> TOUCH[v1.0 touch]
    MAPS --> SKIRM[v0.6 skirmish setup]
```

---

## v0.2 — Base-building RTS ✅

Shipped in PR #2. Harvesters and ore, six structures with three levels, research, production queues, scout cars, tanks, AT teams, possessing vehicles, grid A*, the enemy commander, and victory by destroying the HQ, barracks and factory.

## v0.2.x — Hardening 🔵

| Item | Size | Status | Acceptance criteria |
|---|:-:|---|---|
| Docs overhaul: generated stat tables, balance, testing, controls, contributing, 18 ADRs, screenshots | M | ✅ | `node tools/gen-docs.mjs --check` passes in CI. Every Mermaid diagram parses. |
| Tests in the repo (`tests/`) and a docs workflow | S | ✅ | `python3 tests/smoke.py` and `tests/ai_vs_ai.py` pass locally. |
| Fix: damage tint stuck after returning to command view | S | ✅ | Tint clears on Tab. |
| **Balance: AT team vs tank** ([BALANCE.md](BALANCE.md#known-balance-problems)) | S | 🟡 | Tank DPS per credit against structures is at least the AT team's. Three AI-vs-AI matches still finish in under 25 minutes. |
| **Balance: scout car harassment** | S | 🟡 | A scout kills a harvester in under 60 s. |
| **AI research and match pacing** | S | 🟡 | Both AIs research at least 2 items by 12:00. Three soak runs end between 10 and 25 minutes. |
| Fix: followers block the first-person view when turning in place | S | 🟡 | The formation faces your aim after you turn more than about 70°. |
| Fix: oversized first-person arm model | S | 🟡 | The arm takes up less than 10% of the screen. |
| Confirmation before selling a structure | S | 🟡 | Two clicks or a held key to sell. |

## v0.3 — Tactics 🟡

| Feature | Size | Why | Acceptance criteria |
|---|:-:|---|---|
| Suppression meter | M | Gunners and towers should pin infantry, which rewards flanking. | Suppressed infantry fire at half rate and move at 60% speed, with a HUD icon. Possessed units get a screen-edge effect instead. |
| Cover objects | M | Rocks and sandbags should matter. | Units within 2 m of cover facing the threat take 35% less hit chance. Rocks around points count. |
| Shift-queued waypoints | S | A standard RTS expectation. | Shift + right-click appends orders, and they show as a chain on the overlay. |
| Control groups (Ctrl+1…9) | S | Faster multi-squad command. | Groups survive deaths and appear in the army list. |
| Squad stances | S | Ambushes and guarding. | Aggressive, hold fire, and defensive (returns to its position after chasing). |
| Repair | M | A credit sink and comebacks. | Repair toggle on structures (cost per health point). Vehicles repair near a factory. |
| AI flanking and retreat | M | Waves are predictable. | Waves split into two prongs about 40% of the time. Squads under 30% strength fall back to the staging point. |
| AI scouting | S | The AI currently "knows" where your base is. | The AI sends a scout first and only targets structures it has spotted. |

## v0.4 — Combined arms ⚪

| Feature | Size | Notes |
|---|:-:|---|
| APC | L | Carries one squad. A possessed squad leader can mount and dismount with F. Needs the waypoint work first. |
| Artillery | M | Long range and needs spotting. Arrives with **grid fog of war**, which replaces the proximity model in ADR 0014. |
| Power grid | M | Power plants. Structures run at 50% speed when power is short (classic C&C tension). |
| Walls and gates | M | Drag to build. They mark the nav grid. |
| Engineers | M | Capture enemy structures and repair friendly ones in the field. |

## v0.5 — Feel and performance ⚪

| Feature | Size | Notes |
|---|:-:|---|
| Instanced infantry | L | One `InstancedMesh` per body part per team. Target: under 400 draw calls at the population cap. |
| Fixed 30 Hz timestep with interpolation | M | Supersedes ADR 0013. Unblocks replays and saves. |
| Settings menu | S | Sensitivity, invert Y, shadow quality, render scale, volume, all stored in localStorage. |
| Layered audio | M | Engines, ambience, short voice lines ("Unit ready", "Base under attack"). Supersedes ADR 0015. |
| Alerts | S | Minimap pings, and the space bar jumps to the last alert. |
| Hit decals, rubble, better deaths | M | Visual feedback. |

## v0.6 — Content ⚪

Two more maps (a river crossing and a mountain pass), a skirmish setup screen (map, credits, difficulty, 1v2), and AI personalities (turtle, rusher, tech).

## v1.0 — Release ⚪

Save and load (needs the fixed timestep), a touch-friendly command view, a short tutorial mission, and an in-game encyclopedia built from `config.js`.

## Ideas 💭

- Co-op command: one player commands while the other takes control of units (WebRTC, needs determinism)
- Hero units with abilities
- A day/night cycle that changes vision ranges
- Map editor exporting JSON

---

## Known issues and tech debt

Honest list, roughly by impact. Each has an owner milestone.

| # | Issue | Where | Impact | Plan |
|---|---|---|---|---|
| 1 | AT team outclasses the tank, and the scout car can't raid | `config.js` | High: unit choice collapses | v0.2.x balance pass |
| 2 | Infantry aren't instanced (about 9 meshes each), so draw calls grow with army size | `models.js` | High at the population cap, not yet measured on real hardware | v0.5 instancing; measure first |
| 3 | The simulation isn't deterministic (variable `dt`, `Math.random`) | `main.js`, `sim.js` | Blocks replays, saves and multiplayer | v0.5 fixed timestep (ADR 0013) |
| 4 | Enemy structures are visible in 3D before they're scouted | `sim.js` / ADR 0014 | Medium: information leak | v0.4 grid fog |
| 5 | Followers can stand in front of you in first person after you turn in place | `sim.js` formation heading | Medium: blocks aim | v0.2.x |
| 6 | AI shots ignore cover once a target is chosen | `sim.js` `fireAt` | Medium | v0.3 cover |
| 7 | Harvesters jostle at a shared refinery dock | `sim.js` separation | Low: a little lost income | v0.3: dock queue |
| 8 | The 4 m nav grid closes narrow gaps between trees | `world.js` | Low: some odd detours | Revisit with bigger maps |
| 9 | AI raiders idle at captured points | `ai.js` | Low: wasted squads | v0.3 AI pass |
| 10 | No settings (sensitivity, invert Y, graphics) | — | Medium for accessibility | v0.5 |
| 11 | Pointer lock can be refused in embedded viewers | `input.js` | Low: drag-to-look fallback exists | Document only |
| 12 | Selling has no confirmation | `input.js` | Low | v0.2.x |
| 13 | No touch support | — | Excludes mobile | v1.0 |
| 14 | First-person arm model is oversized | `player.js` | Cosmetic | v0.2.x |
| 15 | AI-vs-AI matches can stall into long infantry slugfests (33:04 in one reference run) | `ai.js`, `config.js` | Medium: pacing | v0.2.x balance pass, then v0.3 AI retreat and flanking |
| 16 | The AI rarely researches: its research threshold competes with saving for the build order | `ai.js` | Medium: AI never scales | v0.2.x: put research items into `AI.buildOrder` |

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|:-:|:-:|---|
| Frame rate collapses with large armies on laptops | Medium | High | Measure on real hardware now; instancing in v0.5; a lower population cap as a stopgap |
| jsDelivr outage or a breaking change in the Three.js URL | Low | High | Version pinned (0.160.0); a fallback message after 12 s; can vendor `three.module.js` into the repo if needed |
| Balance changes break the AI's build order | Medium | Medium | AI-vs-AI soak tests after every config change ([BALANCE.md](BALANCE.md#balance-test-procedure)) |
| Circular module imports break on a refactor | Low | Medium | Rule: no cross-module calls at import time (ADR 0003); the smoke test catches load errors |
| Scope creep (vehicles, maps, multiplayer) | High | Medium | Milestones with acceptance criteria; nothing starts before its dependencies |

## Targets

| Metric | Target | Current |
|---|---|---|
| Frame rate (1080p, integrated GPU, 150 units) | ≥ 50 fps | Not yet measured (CI renders in software) |
| Draw calls at the population cap | < 1,500 now, < 400 after instancing | Estimated about 2,000 with both sides at the cap |
| Game JavaScript | < 250 KB unminified | About 130 KB |
| Time to playable on broadband | < 3 s | Three.js is 1.27 MB raw (258 KB gzipped) plus about 130 KB of game code |
| AI-vs-AI match length | 10–25 min game time | 15:20 and 33:04 in two reference runs, so it's inconsistent (known issue #15) |
