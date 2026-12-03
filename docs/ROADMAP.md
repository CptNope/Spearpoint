# Spearpoint — roadmap

Status key: ✅ shipped · 🟡 next · ⚪ planned · 💭 idea

```mermaid
timeline
    title Spearpoint milestones
    v0.1 Squad prototype : Command view and possession : Squads follow whoever leads : Capture points and tickets
    v0.2 Base-building RTS : Harvesters and ore : Six structures with three levels : Research : Tanks, scouts, AT teams : Enemy commander AI
    v0.3 Tactics : Suppression and cover : Waypoint queues : Stances : Repair
    v0.4 Combined arms : APC transport : Artillery : Power grid : Walls and gates
    v0.5 Feel and polish : Settings menu : Audio layers : Instanced infantry : Better deaths
    v0.6 Content : More maps : Skirmish setup : Difficulty levels
    v1.0 Release : Campaign-lite : Saves : Touch command view
```

## v0.2 — Base-building RTS ✅

| Feature | Status |
|---|---|
| Harvesters, ore fields, refinery docks, expansion refineries | ✅ |
| HQ, refinery, barracks, factory, armory, gun tower and cannon tower | ✅ |
| Three structure levels with real effects | ✅ |
| Four armory research items | ✅ |
| Production queues with refunds, rally points, population cap | ✅ |
| Battle tank, scout car, harvester; AT team | ✅ |
| Possessing vehicles (drive and aim the turret) | ✅ |
| A* navigation on a grid with string pulling | ✅ |
| Enemy commander: build order, economy, upgrades, raids, waves, defence | ✅ |
| Victory by destroying the enemy HQ, barracks and factory | ✅ |
| ES-module code split, docs, ADRs | ✅ |

## v0.3 — Tactics 🟡

| Feature | Why | Status |
|---|---|---|
| Suppression meter | Gunners and towers pin infantry, which rewards flanking | ⚪ |
| Cover around objectives | Sandbags and rocks reduce incoming accuracy | ⚪ |
| Shift-queued waypoints | Standard RTS expectation | ⚪ |
| Squad stances (aggressive, hold fire, defensive) | Ambushes and guarding | ⚪ |
| Repair (structures and vehicles) | Spend credits to recover, a standard RTS money sink | ⚪ |
| Control groups (Ctrl+1…9) | Faster multi-squad command | ⚪ |
| AI flanking and retreating | Makes waves less predictable | ⚪ |

## v0.4 — Combined arms ⚪

| Feature | Notes |
|---|---|
| APC | Carries one squad; the possessed squad leader can mount and dismount |
| Artillery | Long range, needs spotting, which ties into fog of war |
| Power grid | Power plants; structures go offline without power (classic C&C tension) |
| Walls and gates | Drag-to-build lines |
| Engineers | Capture enemy structures and repair bridges |

## v0.5 — Feel and polish ⚪

- Settings: mouse sensitivity, invert Y, shadow quality, render scale, volume
- Layered audio (engines, ambience, voice barks for "Unit ready" and "Base under attack")
- `InstancedMesh` infantry to raise the unit cap and frame rate
- Hit decals, better deaths, building rubble
- Minimap pings, alerts, and jumping the camera to the last alert

## v0.6 — Content ⚪

- Two more maps (river crossing, mountain pass)
- Skirmish setup screen: map, starting credits, AI difficulty, 1v2
- AI personalities: turtle, rusher, tech

## Ideas 💭

- Co-op command: one player commands while the other possesses units (WebRTC)
- Hero units with abilities
- A day/night cycle that changes vision ranges
