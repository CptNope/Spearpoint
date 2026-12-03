# Spearpoint — game design

Spearpoint is a base-building RTS in the browser with one twist: at any moment you can drop into **any** soldier or vehicle you own and fight in first or third person. The squad you take over forms up on you and follows. Return to the map and the AI picks the unit back up.

## Pillars

| Pillar | What it means in practice |
|---|---|
| One battle, two scales | Command view and soldier view run the same simulation. Switching is a 0.75 s camera fly-to, never a loading screen. |
| Any unit, not just heroes | Riflemen, AT soldiers, tanks, scout cars and harvesters can all be possessed. |
| Classic RTS backbone | Harvest → build → train → upgrade → destroy the enemy base. Familiar to anyone who has played C&C or StarCraft. |
| Readable at a glance | Low-poly shapes, cobalt vs signal red, gold for ore and command. Every number on screen means something. |
| Runs anywhere | Static files on GitHub Pages, no install, no build step. |

## Core loop

```mermaid
flowchart LR
    O[Ore fields] -->|harvester mines| H[Harvester]
    H -->|unloads at dock| R[Refinery]
    R -->|credits| C((Credits))
    P[Capture points A/B/C] -->|+2 credits/s each| C
    C --> B[Build structures]
    C --> T[Train squads & vehicles]
    C --> U[Upgrades & research]
    B --> T
    T --> A[Army]
    U --> A
    A -->|take & hold| P
    A -->|destroy| E[Enemy HQ, barracks, factory]
    E --> W{Victory}
```

## Win and loss

A side is **defeated when it has no headquarters, barracks or vehicle factory left**. Refineries, armories and towers don't keep you alive, so a base that's lost its production is finished even if a few towers remain. There are no tickets.

## Economy

| Setting | Value |
|---|---|
| Starting credits | 2,000 |
| Harvester load | 300 ore |
| Mining rate | 42 ore/s while parked in a field |
| Unload time | 1.2 s at a refinery dock |
| Ore per field | 10,000, regrowing 2/s up to the cap |
| Fields | 6 (mirrored): two home, two forward, two exposed on the flanks |
| Harvesters move on from a field below | 400 ore |
| Capture point income | +2 credits/s per point held |
| Population cap | 100 (infantry 1 each, vehicles 2–4) |
| Sell refund | 50% of the money invested, scaled by remaining health |

**Build radius.** Structures must be within 42 m of a finished friendly structure (more with HQ upgrades). **Refineries are the exception:** they can be placed beside any ore field, which is how you expand.

### Harvester behaviour

```mermaid
stateDiagram-v2
    [*] --> toField
    toField --> mine: arrived at a spot in the field
    mine --> toRef: full, or field ran dry
    mine --> toField: field emptied, nothing carried
    toRef --> unload: parked at refinery dock
    unload --> toField: credits paid out
    toField --> toField: field below 400 ore → pick another
    note right of toRef: no refinery → wait in place
```

A player who drives a harvester by hand can mine by stopping inside a field and unload by stopping on a refinery dock.

## Tech tree

```mermaid
flowchart TD
    HQ[Headquarters] --> REF[Refinery]
    HQ --> BAR[Barracks]
    HQ --> FAC[Vehicle factory]
    HQ --> ARM[Armory]
    HQ --> GT[Gun tower]
    HQ --> CT[Cannon tower]
    BAR --> RS[Rifle squad]
    BAR -->|level 2| AT[AT team]
    FAC --> HV[Harvester]
    FAC --> SC[Scout car]
    FAC -->|level 2| TK[Battle tank]
    REF -->|free| HV
    ARM --> R1[Infantry weapons]
    ARM --> R2[Body armour]
    ARM --> R3[Vehicle plating]
    ARM --> R4[Ore processing]
```

## Structures

| Structure | Cost | Build time | Health | Footprint radius | Role |
|---|---:|---:|---:|---:|---|
| Headquarters | start only | — | 4,000 | 8 | Anchor of the base. Losing it counts towards defeat. |
| Refinery | 1,400 | 20 s | 2,000 | 7 | Harvester dock. Comes with a free harvester. Can be built at any ore field. |
| Barracks | 500 | 15 s | 1,800 | 6.5 | Trains infantry squads. |
| Vehicle factory | 1,200 | 25 s | 2,600 | 8 | Builds harvesters, scout cars and tanks. |
| Armory | 800 | 20 s | 1,500 | 5.5 | Researches global upgrades. |
| Gun tower | 450 | 10 s | 900 | 2.4 | Anti-infantry machine gun. |
| Cannon tower | 750 | 14 s | 1,300 | 2.8 | Anti-armour cannon with splash. |

### Structure upgrades (levels 1 → 3)

Every structure can be upgraded twice. An upgrade uses the structure's queue, so a barracks that is upgrading isn't training.

| Structure | L2 cost / time | L3 cost / time | Each level gives |
|---|---|---|---|
| Headquarters | 1,200 / 25 s | 2,000 / 35 s | +35% health, +10 m build radius |
| Refinery | 700 / 22 s | 1,400 / 28 s | +30% health, +15% ore value |
| Barracks | 250 / 18 s | 500 / 23 s | +30% health, +25% training speed; L2 unlocks the AT team |
| Vehicle factory | 600 / 26 s | 1,200 / 34 s | +30% health, +25% build speed; L2 unlocks the battle tank |
| Armory | 400 / 22 s | 800 / 28 s | +30% health |
| Gun tower | 250 / 14 s | 450 / 17 s | +40% damage, +12% range, +50% health |
| Cannon tower | 400 / 17 s | 750 / 21 s | +40% damage, +12% range, +50% health |

### Research (Armory)

| Research | Cost | Time | Effect |
|---|---:|---:|---|
| Infantry weapons | 700 | 30 s | +20% infantry damage |
| Body armour | 700 | 30 s | +20% infantry health (existing soldiers too) |
| Vehicle plating | 900 | 35 s | +25% vehicle health (existing vehicles too) |
| Ore processing | 900 | 35 s | +25% credits per harvester load |

## Units

### Squads (Barracks)

| Squad | Cost | Time | Soldiers | Requires |
|---|---:|---:|---|---|
| Rifle squad | 350 | 14 s | Leader rifle, 3 riflemen, gunner, marksman | — |
| AT team | 450 | 16 s | Leader rifle, 3 AT soldiers | Barracks L2 |

### Vehicles (Factory)

| Vehicle | Cost | Time | Health | Speed | Weapon | Pop | Requires |
|---|---:|---:|---:|---:|---|---:|---|
| Harvester | 800 | 18 s | 900 | 5.5 | — | 2 | — |
| Scout car | 450 | 12 s | 380 | 10 | Machine gun | 2 | — |
| Battle tank | 1,000 | 24 s | 1,400 | 5.2 | 120 mm cannon | 4 | Factory L2 |

### Weapons

Damage is multiplied by the target class: infantry, vehicle or building.

| Weapon | Used by | Range | Damage | Fire interval | vs inf | vs veh | vs bld | Notes |
|---|---|---:|---:|---:|---:|---:|---:|---|
| Rifle | Rifleman | 44 | 14 | 0.32 s | 1 | 0.12 | 0.08 | 30-round mag |
| LMG | Gunner | 40 | 8 | 0.10 s | 1 | 0.15 | 0.10 | 90-round belt |
| Marksman rifle | Marksman | 72 | 48 | 1.35 s | 1 | 0.08 | 0.05 | Scoped zoom |
| Rocket | AT soldier | 52 | 110 | 3.4 s | 0.45 | 1.6 | 1.3 | Projectile, 2.5 m splash |
| Machine gun | Scout car | 44 | 9 | 0.11 s | 1 | 0.25 | 0.15 | Turret |
| Cannon | Battle tank | 58 | 165 | 3.0 s | 0.7 | 1 | 1 | Projectile, 3.2 m splash |
| Tower MG | Gun tower | 50 | 12 | 0.14 s | 1 | 0.25 | 0.1 | Scales with level |
| Tower cannon | Cannon tower | 62 | 150 | 3.2 s | 0.6 | 1.1 | 0.9 | Scales with level |

Head shots by the player deal 2.2×. A possessed soldier takes 30% less damage, and AI shooters are 45% less accurate against them, so dropping in feels heroic but not invincible.

## Taking control (possession)

| You take control of | Controls | Squad behaviour |
|---|---|---|
| Any soldier | WASD, sprint, aim, fire, reload | If the squad is following, you become its leader and it forms a wedge on you. T sends it to the crosshair, G toggles follow or hold. |
| Tank or scout car | W/S throttle, A/D steer, mouse aims the turret | Single vehicle; fires where you aim once the turret lines up. |
| Harvester | Drive it | Mines when stopped in ore, unloads when stopped on a dock. Resumes automatic harvesting when you leave it. |

When the unit you control dies, control passes to the next soldier in the squad, and back to the command view if none are left.

## Enemy commander

```mermaid
stateDiagram-v2
    direction LR
    [*] --> Economy
    Economy --> Build: credits ≥ next build-order item
    Build --> Economy
    Economy --> Produce: barracks or factory idle
    Produce --> Stage: squad or vehicle ready
    Stage --> Raid: fewer than 2 squads contesting points
    Stage --> Wave: time ≥ next wave and staged squads ≥ wave size
    Wave --> Wave: target destroyed → next nearest structure
    Stage --> Defend: player units within 55 m of a structure
    Raid --> Defend
    Defend --> Stage: threat gone
```

The build order lives in `AI.buildOrder` in `src/config.js`: factory → gun tower → factory upgrade → second refinery → armory → barracks upgrade → cannon tower and so on. The first wave comes no earlier than 3:20 with 3 groups, and each later wave adds one group, up to 8.
