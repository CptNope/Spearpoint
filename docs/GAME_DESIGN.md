# Spearpoint — game design

Spearpoint is a base-building RTS in the browser with one twist: at any moment you can drop into **any** soldier or vehicle you own and fight in first or third person. The squad you take over forms up on you and follows. Return to the map and the AI picks the unit back up.

![A blue battle tank and rifle squad advance on the red base](img/hero.jpg)

> **Numbers on this page are generated from `src/config.js`** by `node tools/gen-docs.mjs` ([ADR 0018](adr/0018-generated-stat-tables.md)). Edit the config and rerun the script; don't edit tables between `gen` markers by hand. For damage per second, time-to-kill and income maths, see [BALANCE.md](BALANCE.md).

## Contents

- [Pillars](#pillars)
- [Core loop](#core-loop)
- [Win and loss](#win-and-loss)
- [The map](#the-map)
- [Economy](#economy)
- [Tech tree](#tech-tree)
- [Structures](#structures)
- [Units](#units)
- [Weapons](#weapons)
- [Taking control](#taking-control)
- [Enemy commander](#enemy-commander)
- [Design questions still open](#design-questions-still-open)

## Pillars

| Pillar | What it means in practice | How we check it |
|---|---|---|
| One battle, two scales | Command view and direct control run the same simulation. Switching is a 0.75 s camera fly-to. | Possession works from the map, the army list and the command card, mid-fight. |
| Any unit, not just heroes | Riflemen, AT soldiers, tanks, scout cars and harvesters can all be possessed. | Each unit type has a control scheme and a HUD readout. |
| Classic RTS backbone | Harvest → build → train → upgrade → destroy the enemy base. | An AI-vs-AI match reaches a finish without any player input. |
| Readable at a glance | Low-poly shapes, cobalt vs signal red, gold for ore and command. | A screenshot tells you who's winning and where the fight is. |
| Runs anywhere | Static files, no install, no build step. | Opening the GitHub Pages URL is the whole install. |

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

The design target is a **10–25 minute** match. With the v0.4 siege AI, working pathfinding, suppression and the symmetric map, 36 of 36 AI-vs-AI matches end in that window, with a median of 14.3 minutes ([BALANCE.md](BALANCE.md#re-measured-after-the-navigation-rebuild)). Player-vs-AI length hasn't been measured yet. The phases below are the intended shape.

| Phase | Time | Player goals |
|---|---|---|
| Opening | 0:00–2:00 | Send the starting rifle squad to a capture point. Build a factory or a second harvester. |
| Build-up | 2:00–6:00 | Gun tower facing the centre, factory upgrade for tanks, expansion refinery, armory. |
| First contact | ~3:20 onward | The AI's first wave (3 groups) hits your nearest structure. Hold with towers and squads. |
| Mid game | 6:00–12:00 | Tanks and AT teams appear, research comes online, fights for the forward and flank fields. |
| Closing | 12:00+ | Push waves of 5–8 groups into the enemy base. Kill the factory and barracks first, then the HQ. |

## Win and loss

A side is **defeated when it has no headquarters, barracks or vehicle factory left** (counting ones still under construction), whether they were destroyed or captured by engineers. Refineries, armories and towers don't keep you alive. There are no tickets ([ADR 0007](adr/0007-capture-points-as-income.md)).

A match can be saved at any point and picked up later: three slots and an autosave every 3 minutes, and a loaded match carries on exactly as it would have ([ADR 0044](adr/0044-save-and-load.md)). New players can start with the tutorial: a guided Valley match against a passive enemy, ten steps from moving the view to clearing an enemy team off point C ([ADR 0046](adr/0046-tutorial-mission.md)). The numbers in this document are also in the game's encyclopedia, worked out from the same tables ([ADR 0045](adr/0045-encyclopedia-from-config.md)).

## The map

![Overview of the map from above](img/map.jpg)

The valley: a 440 m map, point-symmetric through the centre: terrain, trees, rocks and sandbags at (x, z) are matched at (−x, −z), so neither side has better ground ([ADR 0026](adr/0026-fair-map.md)). Blue starts at the bottom (south) and red at the top.

| Feature | Blue side | Centre | Red side |
|---|---|---|---|
| Base (flattened, about 40 m) | (0, −170) | — | (0, 170) |
| Home ore field | (58, −148) | — | (−58, 148) |
| Forward ore field | (−66, −62) | — | (66, 62) |
| Flank ore field (exposed) | (160, −70) | — | (−160, 70) |
| Capture points | A (−112, −12) | B (0, 0) | C (112, 12) |

The terrain is a seeded procedural heightfield, so it's the same every match. Rock clusters ring each capture point, and tree clusters break up lines of sight in the mid-field. Each capture point has two sandbag arcs, one facing each base, and three more pairs of arcs sit in the field.

### Three maps

Every map is point-symmetric in the same way, with bases at (0, ±170) and capture points on a centre line ([ADR 0039](adr/0039-maps-river-and-pass.md)). Pick one on the start screen.

| Map | What splits it | Crossings | Capture points |
|---|---|---|---|
| Valley | Nothing: rolling open ground | Anywhere | A (−112, −12), B (0, 0), C (112, 12) |
| River crossing | A river 22 m wide and 5.5 m deep, winding through the middle, widening round an island | Two dry gravel fords on the flanks, and two bridges (9 m wide) to the island in the middle ([ADR 0043](adr/0043-river-island-bridges-and-water.md)) | A on the north bank beyond the left ford (−110, 46) and C on the south bank beyond the right one (110, −46), one on each side's bank; B on the island (0, 0) |
| Mountain pass | A ridge of about 20–34 m | A narrower central pass (about 20 m) and two flank passes (about 36 m) | In the passes: (−128, 10), (0, 0), (128, −10) |

Deep water, cliffs and the ridge are impassable for every unit, and nothing can be built on them. On the river and pass maps the crossings are where fights happen, so holding the points means holding the crossings.

### 1v2

Pick *Two* opponents on the start screen to face two allied enemy commanders ([ADR 0042](adr/0042-one-versus-two.md)). On any map, their bases sit side by side on the far half, at (−110, 165) and (110, 165), each with its own home ore field. They share sight, gates and capture points (a point's income is split between them), and they never shoot each other. Both use the difficulty and personality you chose. They attack together: one joins the other's attack on the same target, from its own side, and the two waves go in at the same time ([ADR 0047](adr/0047-allied-commanders-attack-together.md)). You win when both are beaten.

Two bases would double the enemy's economy, so in 1v2 each enemy's ore is worth 55%. That puts 1v2 on Normal just past 1v1 on Hard in AI-vs-AI tests. It's easier on the river and pass maps, where the chokepoints help you defend.

### Fog of war

Each side sees only what its units and structures can see, on a 4 m grid redrawn every 0.3 s ([ADR 0032](adr/0032-grid-fog-and-artillery.md)). Ground you've never seen is nearly black; ground you've seen but can't see now is dimmed; trees, rocks and ore darken with it. The minimap carries the same shroud. Enemy units show only while one of yours can see them. Enemy structures appear once you find them and stay on the map, as last seen, after you move on. In first and third person the fog is lighter, so a soldier can still read the ground ahead.

Hills, the mountain ridge and river banks block sight ([ADR 0041](adr/0041-terrain-sight.md)). Soldiers see from 1.7 m, vehicles from 2.6 m and structures from their roof, so a tower sees over a low crest that hides the ground from a soldier. You can see across the river to the far bank, and nothing over the ridge. Trees don't block sight, but they do block shots.

<!-- gen:fog -->
| Sees | Metres |
|---|---|
| Infantry | 60 |
| Scout car | 95 |
| Other vehicles | 60 |
| Artillery | 40 |
| Structures | 45 past their edge |
| Towers | 65 past their edge |
<!-- /gen:fog -->

Scout cars see furthest: one parked on a hill is the eyes your artillery needs. Sight isn't blocked by hills or trees yet.

## Economy

<!-- gen:economy -->
| Setting | Value |
|---|---|
| Starting credits | 2,000 |
| Harvester load | 300 ore |
| Mining rate | 42 ore/s while parked in a field |
| Unload time | 1.2 s |
| Ore per field | 14,000, regrowing 5/s up to the cap |
| Ore fields | 6 (mirrored pairs) |
| Harvesters move on below | 400 ore |
| Capture point income | +2 credits/s per point held (3 points) |
| Capture speed | 0.05 of the bar per second per soldier, up to 4 soldiers |
| Build radius | 42 m from a finished structure (refineries: any ore field) |
| Population cap | 100 (infantry 1 each, vehicles 2/2/2/3/4) |
| Sell refund | 50% of the money invested, scaled by health |
| Vehicle repair | 2.5% of health per second within 25 m of your own vehicle factory, free |
| Structure repair | toggle on the command card: 2% of health per second, 0.25 credits per health point; stops when full, pauses without credits |
<!-- /gen:economy -->

**Expansion.** Refineries are the one structure that can be placed beside any ore field, outside the build radius ([ADR 0005](adr/0005-harvester-economy.md)). A new refinery comes with a free harvester. Harvester income per trip length is in [BALANCE.md](BALANCE.md#harvester-income).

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

Right-clicking an ore field with a harvester selected makes that field its preferred one. A player driving a harvester mines by stopping inside a field and unloads by stopping on a refinery dock.

### Power

Every structure but the HQ and power plants uses power once it's finished, and the HQ supplies enough for the starting base. Your first vehicle factory tips you over, so the first real choice of a match is a power plant before or after it ([ADR 0029](adr/0029-power-grid-and-engineers.md)).

<!-- gen:power -->
| Rule | Value |
|---|---|
| Supply | Headquarters +50; Power plant +60 (80 and 100 at levels 2 and 3) |
| Draw | refinery 20, barracks 15, vehicle factory 25, armory 20, gun tower 10, cannon tower 20 |
| Counted | finished structures only: a structure under construction neither uses nor supplies power |
| Short power | when draw exceeds supply, every structure of that side runs at 50% speed: construction, training, building vehicles, upgrades, research and tower fire |
| Damaged plants | a power plant below 50% health gives 50% of its supply |
<!-- /gen:power -->

The meter under your credits shows power used against power supplied, and turns red when you're short. Each build-menu button shows the power a structure adds (+) or uses (−), in red when building it would leave you short. Placing one tells you how much you'd have to spare. Power plants are worth raiding: half health halves their output, and a base that goes short trains, builds and shoots at half speed.

## Tech tree

```mermaid
flowchart TD
    HQ[Headquarters] --> PWR[Power plant]
    HQ --> REF[Refinery]
    HQ --> BAR[Barracks]
    HQ --> FAC[Vehicle factory]
    HQ --> ARM[Armory]
    HQ --> GT[Gun tower]
    HQ --> CT[Cannon tower]
    HQ --> WL[Walls and gates]
    BAR --> RS[Rifle squad]
    BAR -->|level 2| AT[AT team]
    BAR --> EN[Engineer team]
    FAC --> HV[Harvester]
    FAC --> SC[Scout car]
    FAC --> AP[APC]
    FAC -->|level 2| TK[Battle tank]
    FAC -->|level 2| AR[Artillery]
    REF -->|free| HV
    ARM --> R1[Infantry weapons]
    ARM --> R2[Body armour]
    ARM --> R3[Vehicle plating]
    ARM --> R4[Ore processing]
```

<!-- gen:unlocks -->
| Unlock | Requires |
|---|---|
| Rifle squad | — |
| AT team | Barracks L2 |
| Engineer team | — |
| Harvester | — |
| Scout car | — |
| APC | — |
| Artillery | Vehicle factory L2 |
| Battle tank | Vehicle factory L2 |
| Research | Armory |
| Structures | any finished structure within the build radius |
<!-- /gen:unlocks -->

## Structures

![Command view of the blue base mid-game](img/base.jpg)

![Vehicle factory selected, with its command card](img/build.jpg)

<!-- gen:structures -->
| Structure | Cost | Build | Health | Power | Radius | Height | Notes |
|---|---:|---:|---:|---:|---:|---:|---|
| Headquarters | start only | — | 4,000 | +50 | 8 | 9 | base anchor |
| Power plant | 500 | 12 s | 1,100 | +60 | 5 | 7 | supplies power |
| Refinery | 1,400 | 20 s | 2,000 | −20 | 7 | 7 | comes with a free harvester |
| Barracks | 500 | 15 s | 1,800 | −15 | 6.5 | 5 | trains Rifle squad, AT team, Engineer team |
| Vehicle factory | 1,200 | 25 s | 2,600 | −25 | 8 | 7 | builds Harvester, Scout car, APC, Battle tank, Artillery |
| Armory | 800 | 20 s | 1,500 | −20 | 5.5 | 6 | researches upgrades |
| Gun tower | 450 | 10 s | 900 | −10 | 2.4 | 6 | weapon: towerMg |
| Cannon tower | 750 | 14 s | 1,450 | −20 | 2.8 | 6.5 | weapon: towerGun |
| Wall | 20 | 2 s | 600 | — | 1.15 | 2.2 | per 2 m segment; no levels |
| Gate | 200 | 8 s | 1,500 | — | 3.6 | 3.2 | opens for your side only; no levels |
<!-- /gen:structures -->

### Upgrades (levels 1 → 3)

Every structure can be upgraded twice. An upgrade uses the structure's queue, so a barracks that's upgrading isn't training. Upgrades restore 25% of health on completion. Each upgrade and research button on the command card states exactly what it changes, with before and after values, for example "Health 900 → **1,350** · Damage per round 12 → **16.8** · Range 50 m → **56 m**". The tables below are generated from the same code.

<!-- gen:upgrades -->
| Structure | L2 cost | L2 time | L3 cost | L3 time | Health L1/L2/L3 | Other per level |
|---|---:|---:|---:|---:|---:|---|
| Headquarters | 1,200 | 25 s | 2,000 | 35 s | 4,000 / 5,400 / 6,800 | build radius +0/+10/+20 m |
| Power plant | 250 | 16 s | 500 | 19 s | 1,100 / 1,430 / 1,760 | power 60/80/100 |
| Refinery | 700 | 22 s | 1,400 | 28 s | 2,000 / 2,600 / 3,200 | ore value ×1/×1.15/×1.3 |
| Barracks | 250 | 18 s | 500 | 23 s | 1,800 / 2,340 / 2,880 | production ×1/×1.25/×1.5 |
| Vehicle factory | 600 | 26 s | 1,200 | 34 s | 2,600 / 3,380 / 4,160 | production ×1/×1.25/×1.5 |
| Armory | 400 | 22 s | 800 | 28 s | 1,500 / 1,950 / 2,400 | — |
| Gun tower | 250 | 14 s | 450 | 17 s | 900 / 1,350 / 1,800 | damage ×1/×1.4/×1.9; range ×1/×1.12/×1.25 |
| Cannon tower | 400 | 17 s | 750 | 21 s | 1,450 / 2,175 / 2,900 | damage ×1/×1.4/×1.9; range ×1/×1.12/×1.25 |
<!-- /gen:upgrades -->

**What each upgrade does, exactly.** The command card shows the same lines on every upgrade button, worked out from the same numbers ([`src/effects.js`](../src/effects.js)):

<!-- gen:upgradeEffects -->
| Structure | Step | Cost | Time | Exactly |
|---|---|---:|---:|---|
| Headquarters | 1 → 2 | 1,200 | 25 s | Health: 4,000 → 5,400<br>Build radius around each structure: 42 m → 52 m<br>Also repairs 25% of its health |
| Headquarters | 2 → 3 | 2,000 | 35 s | Health: 5,400 → 6,800<br>Build radius around each structure: 52 m → 62 m<br>Also repairs 25% of its health |
| Power plant | 1 → 2 | 250 | 16 s | Health: 1,100 → 1,430<br>Power supplied: 60 → 80<br>Also repairs 25% of its health |
| Power plant | 2 → 3 | 500 | 19 s | Health: 1,430 → 1,760<br>Power supplied: 80 → 100<br>Also repairs 25% of its health |
| Refinery | 1 → 2 | 700 | 22 s | Health: 2,000 → 2,600<br>Credits per full harvester load: 300 → 345<br>Also repairs 25% of its health |
| Refinery | 2 → 3 | 1,400 | 28 s | Health: 2,600 → 3,200<br>Credits per full harvester load: 345 → 390<br>Also repairs 25% of its health |
| Barracks | 1 → 2 | 250 | 18 s | Health: 1,800 → 2,340<br>Rifle squad build time: 14 s → 11.2 s<br>AT team build time: 16 s → 12.8 s<br>Engineer team build time: 12 s → 9.6 s<br>Unlocks the AT team<br>Also repairs 25% of its health |
| Barracks | 2 → 3 | 500 | 23 s | Health: 2,340 → 2,880<br>Rifle squad build time: 11.2 s → 9.3 s<br>AT team build time: 12.8 s → 10.7 s<br>Engineer team build time: 9.6 s → 8 s<br>Also repairs 25% of its health |
| Vehicle factory | 1 → 2 | 600 | 26 s | Health: 2,600 → 3,380<br>Harvester build time: 18 s → 14.4 s<br>Scout car build time: 12 s → 9.6 s<br>APC build time: 16 s → 12.8 s<br>Battle tank build time: 24 s → 19.2 s<br>Artillery build time: 26 s → 20.8 s<br>Unlocks the artillery<br>Unlocks the battle tank<br>Also repairs 25% of its health |
| Vehicle factory | 2 → 3 | 1,200 | 34 s | Health: 3,380 → 4,160<br>Harvester build time: 14.4 s → 12 s<br>Scout car build time: 9.6 s → 8 s<br>APC build time: 12.8 s → 10.7 s<br>Battle tank build time: 19.2 s → 16 s<br>Artillery build time: 20.8 s → 17.3 s<br>Also repairs 25% of its health |
| Armory | 1 → 2 | 400 | 22 s | Health: 1,500 → 1,950<br>Also repairs 25% of its health |
| Armory | 2 → 3 | 800 | 28 s | Health: 1,950 → 2,400<br>Also repairs 25% of its health |
| Gun tower | 1 → 2 | 250 | 14 s | Health: 900 → 1,350<br>Damage per round: 12 → 16.8<br>Range: 50 m → 56 m<br>Also repairs 25% of its health |
| Gun tower | 2 → 3 | 450 | 17 s | Health: 1,350 → 1,800<br>Damage per round: 16.8 → 22.8<br>Range: 56 m → 62.5 m<br>Also repairs 25% of its health |
| Cannon tower | 1 → 2 | 400 | 17 s | Health: 1,450 → 2,175<br>Damage per shell: 150 → 210<br>Range: 62 m → 69.4 m<br>Also repairs 25% of its health |
| Cannon tower | 2 → 3 | 750 | 21 s | Health: 2,175 → 2,900<br>Damage per shell: 210 → 285<br>Range: 69.4 m → 77.5 m<br>Also repairs 25% of its health |
<!-- /gen:upgradeEffects -->

### Research (Armory)

Research is global and permanent for the match. Health research also raises the health of units already on the field.

<!-- gen:research -->
| Research | Cost | Time | Effect | Exactly |
|---|---:|---:|---|---|
| Infantry weapons | 700 | 30 s | +20% infantry damage | +20% damage for all your infantry, including the soldier you control<br>Rifleman per round: 14 → 16.8<br>Gunner per round: 8 → 9.6<br>Marksman per shot: 48 → 57.6<br>AT soldier per rocket: 110 → 132<br>Engineer per round: 9 → 10.8 |
| Body armour | 700 | 30 s | +20% infantry health | +20% health for all your infantry, including those already in the field<br>Rifleman health: 100 → 120<br>Gunner health: 125 → 150<br>Marksman health: 90 → 108<br>AT soldier health: 105 → 126<br>Engineer health: 80 → 96 |
| Vehicle plating | 900 | 35 s | +25% vehicle health | +25% health for all your vehicles, including those already in the field<br>Harvester health: 900 → 1,125<br>Scout car health: 380 → 475<br>APC health: 1,000 → 1,250<br>Artillery health: 650 → 812.5<br>Battle tank health: 1,400 → 1,750 |
| Ore processing | 900 | 35 s | +25% credits per load | +25% credits from every load of ore<br>Credits per full load at a level 1 refinery: 300 → 375 |
<!-- /gen:research -->

### Placement rules

A structure can be placed when all of these hold. The ghost turns red and the command card names the first rule that fails.

1. At least 12 m inside the playable area (the map's outer 24 m is raised border).
2. Within the build radius of a **finished** friendly structure. Refineries can instead go beside any ore field.
3. At least 6 m from any other structure, so a tank fits between them. Not on trees, rocks or sandbags, an ore field, a capture point or any unit.
4. It doesn't newly cut off any of your building exits, refinery docks or the ore fields near your refineries from your HQ for your widest vehicle ("Would block a route your vehicles need"). Routes your own walls already block don't count against it.
5. The ground varies by less than 3.2 m across the footprint.
6. You can afford it. Credits are charged at placement, and construction then takes the listed build time.

Walls and gates follow their own, lighter rules (below).

### Walls and gates

Walls are laid as a line of 2 m segments: click where the wall starts and where it ends, or drag from one to the other. A gate dropped on one of your walls replaces the segments under it. Your units walk and drive through your gates, whose doors slide open as they approach; to the enemy, a gate is wall ([ADR 0030](adr/0030-walls-gates-and-ai-capture.md)).

<!-- gen:walls -->
| Rule | Value |
|---|---|
| Wall | 20 credits and 600 health per 2 m segment, 2 s to build each; up to 80 m per wall |
| Gate | 200 credits, 1,500 health, about 7.2 m wide: wide enough for a tank. Dropped on your own wall it replaces the segments under it (refunded) |
| Who passes | walls block everyone; a gate opens for its own side and blocks the other, on the nav grid and physically |
| Sight and fire | walls and gates don't block line of sight, so towers fire over them; shots fired by hand still hit them |
| Placement | near your base, off trees, rocks, ore and capture points, and not on other structures. No vehicle gap or route rule: walls that seal in your production or docks are allowed with a warning, so you can add the gate after |
| Power, levels, capture | none: walls use no power, have no upgrades and can't be captured |
<!-- /gen:walls -->

A wall that seals your barracks, factory or refinery docks off from your HQ is allowed, with a warning, because you may be about to add the gate. Walls slow an attack rather than stop it: the AI breaks the segment most nearly on its way and widens the gap until its tanks fit.

## Units

![Each team's four infantry roles, left to right on each side: rifleman, machine gunner, marksman, rocket trooper; helmets with goggles, vests, packs and a weapon per role](img/soldiers.jpg)

### Squads (Barracks)

<!-- gen:squads -->
| Squad | Cost | Time | Soldiers | Total health | Requires |
|---|---:|---:|---|---:|---|
| Rifle squad | 350 | 14 s | Leader rifleman, rifleman, rifleman, gunner, marksman, rifleman | 630 | — |
| AT team | 550 | 16 s | Leader rifleman, AT soldier, AT soldier, AT soldier | 430 | Barracks L2 |
| Engineer team | 500 | 12 s | Leader engineer, engineer | 172 | — |
<!-- /gen:squads -->

<!-- gen:infantry -->
| Soldier | Health | Speed (m/s) | Weapon |
|---|---:|---:|---|
| Rifleman | 100 | 3.8 | rifle |
| Gunner | 125 | 3.3 | gunner |
| Marksman | 90 | 3.6 | marksman |
| AT soldier | 105 | 3.4 | rocket |
| Engineer | 80 | 3.8 | smg |
<!-- /gen:infantry -->

Squads move in a wedge around their leader. If the leader dies, the soldier with the lowest slot number takes over.

### Engineers

Engineers carry a yellow tool pack and a short SMG that barely scratches structures.

<!-- gen:engineers -->
| Rule | Value |
|---|---|
| Team | 2 engineers, 500 credits, 12 s at the barracks |
| Capture | right-click an enemy structure below 50% health: one engineer goes inside and the structure changes sides. Above that, the team waits beside it |
| Can't capture | Headquarters, Wall, Gate |
| Repair | 15 health per second per engineer on structures, 8 on vehicles; free |
| Reach | 5 m from a structure's edge or a vehicle |
| On their own | with no orders, a team repairs anything damaged within 18 m |
<!-- /gen:engineers -->

- **Capture.** Right-click an enemy structure with engineers selected. Above the threshold they walk over and wait beside it, so you can send them in with the assault that wears it down. A captured structure keeps its level, and anything its old owner had queued is refunded to them. Capturing the last barracks or vehicle factory of a side with no HQ defeats it, just like destroying it.
- **Repair.** Right-click one of your damaged structures or vehicles. Engineers repair for free, unlike the Repair button, which costs credits; the trade is a squad you have to keep alive and in place. With no orders they repair anything damaged nearby by themselves.
- Each engineer captures once: the team of two can take two structures.
- **Engineer you control:** stand beside an enemy structure and press **F** (controller **A**, touch **Capture**). The HUD says when you're close enough, and how much more damage the structure needs.

### Vehicles (Factory)

![Harvester, scout car and battle tank, with a red battle tank alongside](img/vehicles.jpg)

<!-- gen:vehicles -->
| Vehicle | Cost | Time | Health | Speed (m/s) | Turn (rad/s) | Weapon | Pop | Requires |
|---|---:|---:|---:|---:|---:|---|---:|---|
| Harvester | 800 | 18 s | 900 | 5.5 | 1.8 | — | 2 | — |
| Scout car | 450 | 12 s | 380 | 10 | 2.8 | mg | 2 | — |
| APC | 650 | 16 s | 1,000 | 8 | 2.2 | mg | 2 | — |
| Artillery | 1,100 | 26 s | 650 | 4.6 | 1.4 | howitzer | 3 | Vehicle factory L2 |
| Battle tank | 1,000 | 24 s | 1,400 | 5.2 | 1.5 | cannon | 4 | Vehicle factory L2 |
<!-- /gen:vehicles -->

Vehicles are squads of one ([ADR 0004](adr/0004-squads-as-universal-control-group.md)). When you drive them, tanks turn on the spot and wheeled vehicles only steer while moving. Below 35% health a vehicle smokes, and destroyed vehicles leave burnt wrecks for a few seconds. Damaged vehicles repair for free within 25 m of one of your vehicle factories (2.5% of health per second).

### APC

The APC carries one infantry squad: an engineer team to a weakened structure, an AT team past a tower line, a rifle squad to a capture point ([ADR 0031](adr/0031-apc-transport.md)).

<!-- gen:transport -->
| Rule | Value |
|---|---|
| APC | 650 credits, 16 s at the vehicle factory (no upgrade needed), 1,000 health, 8 m/s, a machine gun |
| Capacity | one infantry squad of any kind |
| Boarding | select the squad and right-click the APC; it boards once its leader is within 3.5 m of the APC. Leading a squad yourself: F beside an empty APC, and you take the wheel |
| Riding | passengers can't shoot or be shot, don't take or hold capture points, and still count toward your army size. Orders you give a riding squad go to its APC |
| Unloading | the Unload button on the card (or F while you drive it): the squad steps out behind the APC |
| Destroyed APC | passengers bail out, each losing about 40% of their health (between 24% and 56%); some may not make it |
<!-- /gen:transport -->

Riding is safe but blind: passengers can't fire, so an APC full of AT soldiers is just an APC until it unloads. The army list shows a riding squad as "Riding in APC 1" and the APC as "carrying Alpha"; selecting either shows the Unload button.

### Artillery

A self-propelled howitzer that shells what someone else has found ([ADR 0032](adr/0032-grid-fog-and-artillery.md)). It outranges every tower, so it's the answer to a turtled base, but it's slow, fragile and blind up close: keep a squad with it.

<!-- gen:artillery -->
| Rule | Value |
|---|---|
| Artillery | 1,100 credits, 26 s, needs a level 2 vehicle factory; 650 health, 4.6 m/s |
| Range | 35–150 m; nothing inside the minimum |
| Targets | enemy units your side can see right now (anyone's eyes), or enemy structures your side has spotted. No line of sight needed |
| Firing | only when stopped; one shell every 6.5 s, 210 damage on a direct hit (×1.15 on structures, ×0.6 on vehicles), splash 7 m that reaches structures too |
| Scatter | shells land within 3.5% of the distance (about 5.25 m at full range); half that when you aim it yourself |
| You control it | the camera's pitch sets the range: look down for 35 m, up for 150 m. A ring marks where shells land |
<!-- /gen:artillery -->

## Weapons

Damage is multiplied by the target class (infantry, vehicle or building). AI hit chance is accuracy × (1 − 0.45 × distance/range), × 0.7 while moving, × 1.25 against vehicles and × 1.8 against buildings, capped at 95% ([ADR 0016](adr/0016-asymmetric-combat.md)).

<!-- gen:weapons -->
| Weapon | Used by | Trigger | Range | Damage | Interval | Accuracy | Mag / reload | vs inf | vs veh | vs bld | Projectile | Suppression |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---|---:|
| rifle | Rifleman | automatic | 44 m | 14 | 0.32 s | 50% | 30 / 1.9 s | 1 | 0.12 | 0.08 | hitscan | 5% per round |
| gunner | Gunner | automatic | 40 m | 8 | 0.1 s | 30% | 90 / 3.4 s | 1 | 0.15 | 0.1 | hitscan | 8% per round |
| marksman | Marksman | semi | 72 m | 48 | 1.35 s | 72% | 8 / 2.6 s | 1 | 0.08 | 0.05 | hitscan | 10% per round |
| rocket | AT soldier | semi | 52 m | 110 | 5 s | 62% | 1 / — | 0.45 | 1.6 | 0.6 (towers 1.5) | rocket, 42 m/s, 2.5 m splash | 35% per blast |
| mg | Scout car, APC | automatic | 44 m | 14 | 0.11 s | 42% | 120 / 3 s | 0.7 | 0.45 | 0.15 | hitscan | 7% per round |
| howitzer | Artillery | semi | 150 m | 210 | 6.5 s | 100% | 1 / — | 0.55 | 0.6 | 1.15 | shell, 62 m/s, 7 m splash | 90% per blast |
| cannon | Battle tank | semi | 58 m | 230 | 3 s | 66% | 1 / — | 0.7 | 1 | 1 | shell, 90 m/s, 3.2 m splash | 40% per blast |
| smg | Engineer | automatic | 30 m | 9 | 0.12 s | 40% | 30 / 1.8 s | 1 | 0.08 | 0.05 | hitscan | 4% per round |
| towerMg | Gun tower | automatic | 50 m | 12 | 0.14 s | 55% | ∞ | 1 | 0.25 | 0.1 | hitscan | 6% per round |
| towerGun | Cannon tower | automatic | 62 m | 150 | 3.2 s | 62% | ∞ | 0.6 | 2.6 | 0.9 | shell, 90 m/s, 3 m splash | 35% per blast |
<!-- /gen:weapons -->

### Orders, control groups and stances

- **Queued orders:** Shift + right-click adds an order after the ones a squad already has, and the squad works through them in turn. Selected squads show the chain on the map.
- **Control groups:** Alt (or Ctrl) + 1–9 saves the selection as a group, and 1–9 recalls it. A group keeps whichever of its squads survive.
- **Stances:**
  - **Defensive** (the default): fights near its post and returns.
  - **Aggressive:** chases anything it sees within 45 m.
  - **Hold fire:** shoots only when told to attack.

Details are in [CONTROLS.md](CONTROLS.md#stances). Stances apply to your squads only; the AI commander directs its own.

### Suppression and cover

![A blue rifle squad behind the sandbags at point B, trading fire with a red gun tower and two squads; pinned soldiers show amber chevrons](img/cover.jpg)

Every round that lands near enemy infantry, hit or miss, adds **suppression**: machine guns, cannons and rockets most of all (the Suppression column above). It fades from 1.2 s after the fire stops.

- **Pinned** (50% suppression): an AI-controlled soldier fires at half rate, moves at 60% speed and heads for the nearest rock or sandbag on the far side from the shooter. It shows amber chevrons beside its health bar, and its squad reads "Pinned down" once half the squad is pinned.
- **Your soldier** is never slowed. The screen edges close in instead, so you know you're under fire.
- **Cover:** a soldier within 2 m of a rock or sandbag that lies between them and the shooter is 35% harder to hit. Trees and buildings don't count. Sandbags are low: they block movement but not sight.

So a machine gun or tower pins a squad in the open, and a flank or a cannon is how you dig one out of cover ([ADR 0025](adr/0025-suppression-and-cover.md)).

<!-- gen:combat -->
| Rule | Value |
|---|---|
| Suppression reach | 2.5 m around where a round lands; blasts reach twice their splash radius |
| Fades | from 1.2 s after the last round, 35% per second |
| Pinned at | 50% (AI-controlled infantry only) |
| Pinned effects | 2× time between shots, 60% speed, looks for cover within 7 m |
| Cover | a rock or sandbag within 2 m, on the shooter's side |
| Cover effect | 35% lower hit chance for AI shots |
<!-- /gen:combat -->

**Counters at a glance:** rifles shred infantry but barely scratch armour; rockets and cannons are what kill vehicles and structures; towers make a base expensive to attack without tanks. The numbers behind this are in [BALANCE.md](BALANCE.md).

## Taking control

<table>
<tr><td><img src="img/third-person.jpg" alt="Third-person view leading a rifle squad"></td><td><img src="img/first-person.jpg" alt="First-person view firing a rifle from the hip"></td></tr>
<tr><td align="center">Leading a squad in third person</td><td align="center">First person, from the hip</td></tr>
<tr><td><img src="img/tank.jpg" alt="Driving a battle tank in third person"></td><td><img src="img/firefight.jpg" alt="Blue and red infantry trading tracer fire"></td></tr>
<tr><td align="center">Driving a tank</td><td align="center">Your squad fights on around you</td></tr>
</table>

| You control | Controls | Squad behaviour |
|---|---|---|
| Any soldier | WASD, Shift sprint, aim, fire, R reload, right mouse to aim down sights (sights line up; the marksman gets a scope). Rifles and LMGs are automatic; the marksman rifle and rocket fire once per press | If the squad is following, you become its leader and it forms a wedge on you. **T** sends it to the crosshair, **G** toggles follow or hold, **Q/E** jump to another squadmate. |
| Tank or scout car | W/S throttle, A/D steer, mouse aims the turret | Fires where you aim once the turret lines up. The tank's first-person view is the gunner's sight. |
| Artillery | W/S throttle, A/D steer; mouse turns the gun, looking up and down sets the range | A yellow ring and beacon mark where the shell will land (35–150 m); the HUD shows the range. Fires only when stopped. |
| Harvester | Drive it | Mines when stopped in ore and unloads when stopped on a dock. Automatic harvesting resumes when you leave. |

Shooting by hand uses the soldier model's own hitboxes: head (2.2× damage), chest, hips and legs. Weapons climb with recoil (about 60% recovers on its own) and widen while moving. Controller and touch get light aim assist: look speed drops to 45% while the crosshair is over an enemy. Every control is in [CONTROLS.md](CONTROLS.md), including controller and touch.

A possessed unit takes 30% less damage, and AI shooters are 45% less accurate against it ([ADR 0008](adr/0008-possession-model.md)). When it dies, control passes to the next soldier in the squad, or back to the command view if none are left.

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
    Stage --> Defend: enemy units near a structure
    Raid --> Defend
    Defend --> Stage: threat gone
    Stage --> Scout: no enemy HQ, barracks or factory spotted
    Scout --> Stage: target found
    Stage --> Siege: target known, and wave timer and size met (or dominant)
    state Siege {
        direction LR
        [*] --> Gather
        Gather --> Gather: 40% of big waves split into two prongs
        Gather --> Assault: 75% at the rally, or time up
        Assault --> Assault: target down → next tower guarding the objective, then the objective
    }
    Siege --> Stage: wave spent, broken or stalled
    Stage --> Regroup: squad under 30%
    Regroup --> Stage: merged with another broken squad
```

<!-- gen:ai -->
| Setting | Value |
|---|---|
| Thinks every | 2 s |
| Handicap against a human | waits 10% longer between shots (not in AI-vs-AI matches) |
| Build order | vehicle factory → gun tower → upgrade vehicle factory → cannon tower → refinery → armory → research infantry weapons → upgrade barracks → research vehicle plating → gun tower → upgrade refinery → research ore processing → barracks → cannon tower → research body armour → upgrade headquarters → gun tower → upgrade gun tower → upgrade cannon tower |
| Harvesters per refinery | 2 |
| First wave no earlier than | 5:00 |
| Wave size | 3 groups, +1 per wave, max 8 |
| Infantry squad cap | 7 + 1 per wave sent (up to +3) |
| Tank priority | once tanks unlock, while tanks < 0.5 × infantry squads it saves for a tank: the barracks keeps 3 squads and trains more only with a tank's price (1,000) beyond its savings |
| Defends against units within | 55 m of a structure |
| Between sieges | 90 s after a siege ends; sooner when dominant (after 10:00, with army power 1.6× the enemy's and 60% of its army home) |
| Rally point | 12 m outside the range of every enemy tower it has spotted, on the line back from the objective |
| Gathering | the assault starts when 75% of the wave is at the rally, or after 45 s + travel time |
| Tanks lead | when the wave has vehicles, rifle squads wait 5 s after the tanks and AT teams move off |
| Retreat | squads under 30% strength fall back and regroup; the wave pulls back below 35% of its starting power |
| Called off | after 60 s without damaging the target or getting closer |
| Vehicles rejoin at | 75% health, after repairing at the factory |
| Scouting | targets only enemy structures it has spotted; until it finds an HQ, barracks or factory, a scout car (or a rifle squad) checks the mirror of its own base, then the capture points |
| Flanking | 40% of waves of 4+ squads split into two prongs, the second approaching about 40° round the objective; each clears its own side's towers |
| Power | builds a power plant (behind its HQ when there is room) before any structure that would leave it short, and first of all when it is already short |
| Engineers | one team once it has an armory. It repairs structures below 90% with no enemy within 70 m. When a siege targets a barracks or factory, the team follows the wave to its rally and goes in once the objective is below 75%; within 40 m of it, the wave stops shooting the objective so it can be captured |
| APC | one, once it has an engineer team, as their taxi: it never joins a wave. On a siege the engineers ride to the rally, then right up to the objective once it's weak, and get out within 12 m of it. With no siege it brings them home |
| Artillery | up to 1 artillery piece (the Tech commander 2) once it has two tanks. It goes with the wave like a tank and shells from range |
| Walls | the Turtle walls in once its barracks is upgraded: an arc about 60 m out across the approach to its base (closer if that doesn't fit; if troops stand on the gate spot it tries again for about 80 s), 57° wide, a gate in the middle and the ends open. Other plans don't build walls. If a tank can't reach its siege target, the wave breaks the wall or gate segment that lies most nearly on its way, and keeps widening the gap until tanks fit |
| Assault APC | the Rusher keeps 1 more APC. It loads an infantry squad when a wave launches, rides to the rally, and when the assault starts drives at the target and lets them out within 22 m of it, or sooner: as it reaches a known tower's range, or below 60% health |
| Spotter | the Tech commander keeps up to 2 artillery pieces and a scout car. During a siege the car parks about 86 m from the objective, out of every known tower's reach, so the artillery can shell the defenders it sees; hurt below half health it goes home, and after losing one it waits 2 minutes before sending another |
| Repair | repairs structures below 75% with no enemy within 70 m, when it has 600 credits beyond its savings |
<!-- /gen:ai -->

The commander **saves up** for the next build-order item (structures, upgrades and research) and only trains infantry with money beyond that reserve, always keeping at least 3 squads. Once tanks unlock, while it has fewer tanks than half its infantry squads it saves for one: the barracks keeps three squads and trains more only with a tank's price to spare, and the first two tanks skip the savings queue. It stops building extra towers while it is dominant. The same AI can play blue with `?auto=1` ([ADR 0010](adr/0010-ai-commander.md)).

**Sieges** ([ADR 0022](adr/0022-ai-siege.md)) replace the old waves, which walked into towers one squad at a time:

0. **Scouting.** The AI only plans with enemy structures it has spotted. Until it knows of an HQ, barracks or factory, it sends a scout: its first rifle squad, replaced by a scout car once the factory builds one. The scout checks the mirror of the AI's own base first (the map is mirrored), then the mirrors of its other structures and the capture points.
1. **Objective.** The spotted enemy HQ, barracks or vehicle factory guarded by the fewest known tower guns (weighted by level; cannon towers count more), then the nearest.
2. **Gather.** The wave walks to a rally point outside the reach of every tower it knows of. About 40% of waves with four or more squads split into **two prongs**: the second rallies on an approach swung about 40° round the objective, clears the towers on its own side, and meets the first at the objective. Squads trained meanwhile join it. The assault starts when 75% have arrived.
3. **Assault.** The towers guarding the objective fall first, nearest the rally first, then the objective itself. Tanks and AT teams attack the structure; rifle squads attack-move to it a few seconds later, screening against defenders. When the objective falls, the wave moves on to the next one.
4. **Break off.** A squad under 30% strength leaves. A wave worn below 35% of its starting power, or one that goes 60 s without hurting the target or getting closer, pulls back. Survivors of the same type merge into full squads at home, and damaged vehicles repair at the factory before rejoining.

Squads trained during an assault wait for the next wave rather than walking into the fight alone. Between waves the AI puts damaged structures with no enemy nearby on repair, when it has money to spare ([ADR 0028](adr/0028-ai-scouting-and-flanking.md)). It keeps its power ahead of its needs, putting plants behind its HQ, and keeps one engineer team at home for repairs ([ADR 0029](adr/0029-power-grid-and-engineers.md)). When a siege targets your barracks or factory, its engineers follow the wave and go in once the objective is weak, and the wave holds its fire on it so it can be taken. It doesn't build walls, but it breaks through yours ([ADR 0030](adr/0030-walls-gates-and-ai-capture.md)). Its engineers ride to sieges in an APC and get out right beside the objective ([ADR 0031](adr/0031-apc-transport.md)). Once it has two tanks it adds one artillery piece, which goes with its waves and shells from range ([ADR 0032](adr/0032-grid-fog-and-artillery.md)).

## Design questions still open

| Question | Current answer | Revisit when |
|---|---|---|
| Should vehicles capture points? | No, only infantry, so squads stay relevant late. | If tank-heavy play feels stuck. |
| Is the possession damage bonus too strong? | 30% less damage and 45% lower AI accuracy. | After playtests: watch for "solo tank wins". |
| One resource or two? | One (ore). Power arrives in v0.5 as a second limit. | v0.5 power grid. |
| Can you rebuild an HQ? | No, losing it is permanent, but you survive while a barracks or factory stands. | If comebacks feel impossible. |
| Difficulty levels | Four, from the skirmish setup (ADR 0038). Hard and Brutal give the AI more income per load, and say so on screen. | If Brutal's income bonus feels unfair rather than hard. |
