# Spearpoint

A base-building real-time strategy game in the browser, built with Three.js. Harvest ore, build a base, train squads and tanks, upgrade everything, and destroy the enemy base. At any moment you can **drop into any soldier or vehicle** and fight in first or third person, and the squad you take over forms up and follows you.

**Play:** <https://cptnope.github.io/Spearpoint/>

> Version 0.2 · keyboard and mouse · no build step, so serve the folder with any static server

## What's in the game

| | |
|---|---|
| **Economy** | Harvesters mine gold ore and unload at refineries. Build refineries beside any ore field to expand. Capture points A/B/C pay +2 credits/s each. |
| **Base building** | Headquarters, refinery, barracks, vehicle factory, armory, gun tower, cannon tower. Place them with a ghost preview that checks build radius, slope and overlaps. |
| **Upgrades** | Every structure has three levels. Upgrades unlock AT teams and battle tanks, speed up production, and harden defences. The armory researches four army-wide upgrades. |
| **Units** | Rifle squads (rifles, gunner, marksman), AT teams (rockets), harvesters, scout cars, battle tanks |
| **Take control** | Double-click anything you own. Soldiers: WASD, aim and fire. Vehicles: drive and aim the turret. Your squad follows you, T sends it to your crosshair, and G makes it hold. |
| **Enemy commander** | Follows a build order, expands, upgrades, researches, raids capture points, defends its base and sends growing attack waves. |
| **Win** | Destroy the enemy's HQ, barracks and vehicle factory. |

## How a match flows

```mermaid
flowchart LR
    O[Ore fields] -->|harvesters| R[Refinery]
    R --> C((Credits))
    P[Capture points] -->|+2/s each| C
    C --> B[Structures]
    C --> T[Squads and vehicles]
    C --> U[Upgrades and research]
    B --> T
    T --> A[Army]
    U --> A
    A --> P
    A -->|destroy HQ, barracks, factory| W{Victory}
```

## Controls

| Command view | Taking control |
|---|---|
| **Build menu** (right) → click to place · Shift+click to place another · Esc to cancel | **Double-click** a soldier or vehicle, press **F**, or click a unit in the command card |
| **Left-click** to select a unit or structure · drag to box-select · Shift to add | Soldiers: **WASD** · **Shift** sprint · mouse aim · **click** fire · **right-click** aim · **R** reload |
| **Right-click** to move, attack an enemy unit or structure, send harvesters to an ore field, or set a rally point (with a structure selected) | Vehicles: **W/S** drive · **A/D** steer · mouse aims the turret · **click** fire |
| **Ctrl + right-click** to attack-move · **H** to halt | **V** first or third person · wheel sets the camera distance |
| **WASD** or middle-drag to pan · **Q/E** to rotate · wheel to zoom · **Home** jumps to the HQ | **T** send your squad to the crosshair · **G** squad follows or holds · **Q/E** switch squadmate |
| **1–9** select a group (tap twice to centre) · **Space** centres on the selection | **Tab** back to command view |
| Minimap: click to look, right-click to order | **P** pause · **M** mute |

## Documentation

| Doc | What's in it |
|---|---|
| [Game design](docs/GAME_DESIGN.md) | Pillars, economy, tech tree, stat tables for every structure, unit, weapon, upgrade and research item, plus the AI's behaviour |
| [Architecture](docs/ARCHITECTURE.md) | Module map, entity model, frame loop, unit decision flow, navigation, test options |
| [Roadmap](docs/ROADMAP.md) | Milestones v0.3 to v1.0 |
| [Decision records](docs/adr/README.md) | Why it's built the way it is (10 ADRs) |
| [Design prompt](PROMPT.md) | The brief to paste into future build sessions |
| [Changelog](CHANGELOG.md) | Every release |

## Architecture at a glance

```mermaid
flowchart TD
    main[main.js loop] --> input[input.js] & player[player.js] & sim[sim.js] & ai[ai.js] & hud[hud.js]
    input --> player
    sim --> entities[entities.js] --> models[models.js]
    sim & entities & player --> world[world.js<br/>terrain · nav grid · rays]
    sim & player & entities --> fx[fx.js]
    config[(config.js<br/>all tuning)] -.-> sim & ai & entities & hud
    state[(state.js<br/>shared G)] -.-> sim & ai & input & player & hud
```

```text
index.html        HUD markup, import map, start/end screens
css/style.css     HUD styling
src/config.js     every tuning number (units, buildings, weapons, economy, AI)
src/engine.js     renderer, scene, camera, lights, helpers
src/world.js      terrain, ore, capture points, obstacles, A* grid, ray queries
src/state.js      shared state
src/models.js     low-poly meshes
src/entities.js   spawning, damage, placement rules, levels
src/sim.js        movement, harvesting, combat, projectiles, production
src/ai.js         enemy commander
src/player.js     possession and camera
src/input.js      mouse, keyboard, selection, orders, placement
src/hud.js        HUD, overlay, minimap
src/fx.js         tracers, explosions, smoke, audio
src/main.js       boot and main loop
docs/             design, architecture, roadmap, ADRs
```

## Run locally

ES modules don't load from `file://`, so serve the folder:

```bash
npx serve .            # or: python3 -m http.server
```

Then open <http://localhost:3000> (or port 8000 for Python). To deploy, enable GitHub Pages on `main` with the root folder.

**Test options:** `?speed=8` runs the simulation 8× faster. `?auto=1` lets the AI play blue as well, which gives a hands-off AI-vs-AI match that's useful for balance checks.

## License

MIT © 2026 Jeremy Anderson, see [LICENSE](LICENSE).
