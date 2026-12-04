# Spearpoint

A base-building real-time strategy game in the browser, built with Three.js. Harvest ore, build a base, train squads and tanks, upgrade everything, and destroy the enemy base. At any moment you can **drop into any soldier or vehicle** and fight in first or third person, and the squad you take over forms up and follows you.

**Play:** <https://cptnope.github.io/Spearpoint/> · Version 0.3.0 · keyboard and mouse, controller, or touch · no build step

![The blue base mid-game: refineries, factory, armory, towers, harvesters at work](docs/img/base.jpg)

<table>
<tr>
<td><img src="docs/img/battle.jpg" alt="Rifle squads trading fire near capture point A"></td>
<td><img src="docs/img/tank.jpg" alt="Driving a battle tank in third person"></td>
</tr>
<tr><td align="center">Command a firefight from above…</td><td align="center">…or take the wheel of any tank</td></tr>
<tr>
<td><img src="docs/img/third-person.jpg" alt="Leading a rifle squad in third person"></td>
<td><img src="docs/img/build.jpg" alt="The vehicle factory's command card with production and upgrades"></td>
</tr>
<tr><td align="center">Lead a squad from the front</td><td align="center">Build, train and upgrade</td></tr>
<tr>
<td><img src="docs/img/first-person.jpg" alt="First-person view with a rifle"></td>
<td><img src="docs/img/touch-command.jpg" alt="Touch controls on a phone-sized screen"></td>
</tr>
<tr><td align="center">First person, with every weapon modelled</td><td align="center">Plays on phones and tablets too</td></tr>
</table>

## What's in the game

| | |
|---|---|
| **Economy** | Harvesters mine gold ore and unload at refineries. Build refineries beside any ore field to expand. Capture points A/B/C pay +2 credits/s each. |
| **Base building** | Headquarters, refinery, barracks, vehicle factory, armory, gun tower, cannon tower. Place them with a ghost preview that checks build radius, slope and overlaps. |
| **Upgrades** | Every structure has three levels. Upgrades unlock AT teams and battle tanks, speed up production, and harden defences. The armory researches four army-wide upgrades. |
| **Units** | Rifle squads (rifles, gunner, marksman), AT teams (rockets), harvesters, scout cars, battle tanks |
| **Take control** | Double-click anything you own. Soldiers: WASD, aim down sights, recoil, semi- and fully-automatic weapons. Vehicles: drive and aim the turret. Your squad follows you, T sends it to your crosshair, and G makes it hold. |
| **Looks and feels** | Detailed low-poly soldiers with a weapon per role, knee-bending walk cycles, raised weapons and aim tracking; glowing tracers, muzzle flashes that light the scene, impact sparks, layered synthesised gunfire |
| **Any device** | Keyboard and mouse, a controller (cursor-driven command view, twin-stick combat, light aim assist), or touch (tap, pinch, twist, virtual stick); the HUD adapts to whatever you used last |
| **Enemy commander** | Follows a build order, expands, upgrades, raids capture points, defends its base and sends growing attack waves. |
| **Win** | Destroy the enemy's HQ, barracks and vehicle factory. |

## Quick controls

| Command view | Taking control |
|---|---|
| **Build menu** → click to place · **Shift**+click places another | **Double-click** a unit, or **F** |
| **Left-click / drag** to select · **Right-click** to move, attack, harvest or set a rally point | Soldiers: **WASD** · **Shift** sprint · **click** fire · **right-click** aim · **R** reload |
| **Ctrl + right-click** to attack-move · **H** to halt | Vehicles: **W/S** drive · **A/D** steer · mouse aims the turret |
| **WASD** to pan · **Q/E** to rotate · wheel to zoom · **Home** for the HQ | **V** view · **T** send squad · **G** follow or hold · **Q/E** switch soldier |
| **1–9** groups · **Space** centre · **P** pause · **M** mute | **Tab** back to command view |

**Controller:** left stick moves the cursor or your soldier · right stick pans or looks · **A** select · **X** order · **Y** take control · **RT** fire · **LT** aim · **B** back.
**Touch:** tap to select or order · drag to pan · pinch to zoom · twist to rotate · double-tap to take control · long-press to attack-move; in the field, a virtual stick and buttons.

The full list is in [docs/CONTROLS.md](docs/CONTROLS.md).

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

## Documentation

| Doc | What's in it |
|---|---|
| [Game design](docs/GAME_DESIGN.md) | Pillars, match phases, map, economy, tech tree, placement rules, and generated stat tables for every structure, unit, weapon, upgrade and research item |
| [Balance](docs/BALANCE.md) | Generated DPS, time-to-kill and harvester income tables, known balance problems with options, and the balance log |
| [Controls](docs/CONTROLS.md) | Every input in every mode, for keyboard and mouse, controller and touch |
| [Architecture](docs/ARCHITECTURE.md) | Module map, entity model, frame loop, unit decision flow, navigation, rendering budget, a "where to change what" cookbook |
| [Decision records](docs/adr/README.md) | 21 ADRs with a relationship diagram and a template |
| [Roadmap](docs/ROADMAP.md) | Now/next/later, milestones with acceptance criteria, dependencies, **known issues**, risks, targets |
| [Testing](docs/TESTING.md) | Smoke test, AI-vs-AI soak test, release checklist |
| [Contributing](CONTRIBUTING.md) | Workflow and definition of done |
| [Design prompt](PROMPT.md) | The brief for AI-assisted build sessions |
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
    config -.->|generates tables| docs[docs/*.md]
    state[(state.js<br/>shared G)] -.-> sim & ai & input & player & hud
```

```text
index.html               HUD markup, import map, start/end screens
css/style.css            HUD styling
src/                     game code as native ES modules (no bundler)
  config.js              every tuning number: units, buildings, weapons, economy, AI
  engine.js world.js     renderer and lights · terrain, ore, nav grid, rays
  state.js entities.js   shared state · spawning, damage, placement, levels
  sim.js ai.js           simulation tick · enemy commander
  player.js input.js     possession, viewmodel, camera · device-neutral actions, mouse, keyboard
  gamepad.js touch.js    controller · touch
  hud.js fx.js models.js HUD and minimap · effects and audio · low-poly meshes
tools/gen-docs.mjs       regenerates stat tables in docs from config.js
tests/                   Playwright smoke, touch/controller, AI-vs-AI soak tests, screenshots
docs/                    design, balance, controls, architecture, ADRs, roadmap, testing
```

## Run locally

```bash
npx serve .            # or: python3 -m http.server 8000
```

ES modules don't load from `file://`, so use a server. Add `?speed=8` to fast-forward, or `?auto=1` to watch AI vs AI. GitHub Pages serves `main` from the repository root.

**Tests:** `pip install playwright && python3 -m playwright install chromium`, then `python3 tests/smoke.py`, `python3 tests/input_test.py` and `python3 tests/ai_vs_ai.py`. **Docs:** `node tools/gen-docs.mjs` after any change to `src/config.js`.

## License

MIT © 2026 Jeremy Anderson, see [LICENSE](LICENSE).
