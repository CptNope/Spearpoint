# Spearpoint — architecture

Static site, native ES modules, Three.js 0.160 from jsDelivr through an import map. No bundler, no npm install, no build step: GitHub Pages serves the repo as-is. The reasons are in [ADR 0002](adr/0002-three-js-static-site.md) and [ADR 0003](adr/0003-es-modules-without-bundler.md).

## File layout

| Path | Responsibility |
|---|---|
| `index.html` | HUD markup, start and end screens, import map, entry script |
| `css/style.css` | All HUD styling |
| `src/config.js` | **Every tuning number**: weapons, units, squads, vehicles, buildings, upgrades, research, economy, AI build order |
| `src/engine.js` | Renderer, scene, camera, sky, lights, math helpers, material cache |
| `src/world.js` | Heightfield, scenery, ore fields, capture points, obstacles, nav grid + A*, ray queries |
| `src/state.js` | The shared state object `G` and small selectors |
| `src/models.js` | Low-poly mesh builders for infantry, vehicles, buildings and placement ghosts |
| `src/entities.js` | Spawning, damage, death, building placement rules, levels |
| `src/sim.js` | The simulation tick: movement, harvesting, combat, projectiles, construction, production, capture, spotting |
| `src/ai.js` | Enemy commander (also drives blue with `?auto=1`) |
| `src/player.js` | Possession, direct control of soldiers and vehicles, the camera rig |
| `src/input.js` | Keyboard and mouse, selection, orders, placement, HUD buttons |
| `src/hud.js` | DOM HUD, overlay canvas, minimap, toasts |
| `src/fx.js` | Tracers, projectile meshes, explosions, smoke, order pings, synthesised audio |
| `src/main.js` | Boot, initial bases, main loop, end of match |

## Module dependencies

```mermaid
flowchart TD
    main --> engine & world & entities & sim & ai & player & input & hud & fx
    input --> player & entities & sim & hud & models & world
    player --> sim & entities & world & hud & fx
    ai --> sim & entities & world
    sim --> entities & world & fx & hud
    entities --> models & world & fx & hud
    hud --> world
    hud -.->|runtime only| sim & entities
    models --> engine
    fx --> engine & world
    world --> engine
    config[(config.js)]
    state[(state.js)]
    sim & ai & entities & hud & player & input --> config & state
```

`config.js` and `state.js` are leaves. Cycles (for example `hud ↔ sim`) are safe because no module calls into another at import time; everything runs from `main.js` after all modules have loaded.

## Entity model

```mermaid
classDiagram
    class Squad {
      id, team, type (rifle / at / veh)
      call
      units
      leader
      order (move / amove / attack)
      hold
      follow
      sel
    }
    class Unit {
      kind (inf / veh)
      type (rifle, gunner, marksman, rocket, harvester, scout, tank)
      p, h heading, th turret heading
      hp, maxhp, W weapon
      path, goal
      tgt (Unit or Building)
      carry, hs harvester state
    }
    class Building {
      isBuilding
      type, team, lvl 1 to 3
      built 0 to 1
      queue
      rally, exit, dock
      obs
    }
    class QueueItem {
      kind (squad / veh / upgrade / research)
      key, cost, time, t, pop
    }
    Squad "1" o-- "1..6" Unit
    Building "1" o-- "0..5" QueueItem
```

**Every controllable thing belongs to a squad.** A vehicle is a squad of one, so selection, orders, the army list and possession all work the same way for soldiers and vehicles. See [ADR 0004](adr/0004-squads-as-universal-control-group.md).

## Frame loop

```mermaid
sequenceDiagram
    participant RAF as requestAnimationFrame
    participant In as input / player
    participant Sim as sim.js (×speed)
    participant AI as ai.js
    participant Cam as camera rig
    participant R as renderer + HUD
    RAF->>In: command-view pan, possessed unit input & firing
    loop SPEED times (default 1)
        RAF->>Sim: unit AI → separation → mesh sync → buildings → projectiles → capture → spotting → ore
        RAF->>AI: enemy commander tick (and blue with ?auto)
        RAF->>RAF: check victory / defeat
    end
    RAF->>Cam: target pose for the current mode, fly-to blend, FOV, shadow follow
    RAF->>R: fx update, WebGL render, overlay canvas
    RAF->>R: HUD panels at 5 Hz, crosshair + minimap every frame
```

`dt` is capped at 50 ms. Pause stops the simulation but keeps rendering.

## How a unit decides what to do

```mermaid
flowchart TD
    U[Unit] --> P{Possessed?}
    P -- yes --> PI[player.js input]
    P -- no --> HV{Harvester?}
    HV -- yes --> HS[harvester state machine]
    HV -- no --> L{Squad leader?}
    L -- yes --> O{Order}
    O -- move --> PATH[A* path to point]
    O -- amove --> AM{Target within 75% range?}
    AM -- yes --> HALT[Halt and fight]
    AM -- no --> PATH
    O -- attack --> AT{In range with line of sight?}
    AT -- yes --> HALT
    AT -- no --> PATH
    O -- none --> HOLD[Hold position]
    L -- no --> F{Far from slot >14 m?}
    F -- yes --> PATH2[A* to formation slot]
    F -- no --> SLOT[Steer to wedge slot around leader or hold point]
    PATH & HALT & HOLD & PATH2 & SLOT --> C[combat: scan 0.35–0.55 s, line of sight, turn, fire]
```

## Navigation

- A 4 m grid (110 × 110 cells) covers the map. Trees, rocks and buildings mark the cells they cover (radius + 1.2 m clearance). Buildings mark cells when placed and unmark them when destroyed or sold.
- `findPath` is A* with 8-way moves and no corner cutting. The path is then string-pulled with grid line-of-sight checks, which usually leaves just a few waypoints.
- Units make local corrections with pairwise separation (vehicles push infantry, not the other way round) and push-out from obstacles.
- **Stuck detection:** if a unit gets no closer for 1.5 s it repaths, and after 4 failures it drops the order.

Why a grid rather than a navmesh: [ADR 0006](adr/0006-grid-astar-navigation.md).

## Combat resolution

- **AI shots** roll to hit from weapon accuracy, distance falloff, movement and target class. A miss still draws a tracer to a scattered point.
- **Player shots** are ray casts from the crosshair against units (head, chest and legs spheres for infantry; one sphere per vehicle), buildings, terrain and obstacles.
- **Projectile weapons** (rockets, shells) fly visibly and deal damage on arrival. Splash damage hits enemy units within the splash radius with linear falloff.

## Developer and test options

| URL option | Effect |
|---|---|
| `?speed=N` | Runs the simulation N times per frame (1–16) |
| `?auto=1` | The AI also plays blue, which gives a hands-off AI-vs-AI match for balance testing |

`window.__spearpoint` exposes the state object, and `window.__spearpointDebug.project(x,y,z)` returns screen coordinates. The automated browser tests use both: a typical check is an AI-vs-AI match at `?auto=1&speed=16` that should reach victory or defeat with no console errors.
