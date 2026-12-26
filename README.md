# Spearpoint

A base-building real-time strategy game in the browser, built with Three.js. Harvest ore, build a base, train squads and tanks, upgrade everything, and destroy the enemy base. At any moment you can **drop into any soldier or vehicle** and fight in first or third person, and the squad you take over forms up and follows you.

**Play:** <https://cptnope.github.io/Spearpoint/> or [on itch.io](https://cptnope.itch.io/spearpoint) · Version 1.0.0-alpha.22 · keyboard and mouse, controller, or touch · no build step

![A blue battle tank and rifle squad advance on the red base while a shell bursts on the red line](docs/img/hero.jpg)

<p align="center"><img src="docs/img/gameplay.gif" width="720" alt="Three seconds of play: leading a rifle squad in third person, firing at red infantry in front of their base"></p>

<table>
<tr>
<td><img src="docs/img/base.jpg" alt="Command view of the blue base mid-game: refineries, factory, towers and harvesters"></td>
<td><img src="docs/img/firefight.jpg" alt="Blue and red infantry trading tracer fire across open ground"></td>
</tr>
<tr><td align="center">Build a base and run the economy…</td><td align="center">…command the firefight…</td></tr>
<tr>
<td><img src="docs/img/third-person.jpg" alt="Leading a rifle squad in third person toward the red base"></td>
<td><img src="docs/img/first-person.jpg" alt="First-person view firing a rifle from the hip at red infantry"></td>
</tr>
<tr><td align="center">…or drop in and lead a squad from the front</td><td align="center">First person, with every weapon modelled</td></tr>
<tr>
<td><img src="docs/img/tank.jpg" alt="Driving a battle tank in third person, turret on a red gun tower"></td>
<td><img src="docs/img/build.jpg" alt="The vehicle factory's command card with production and upgrades"></td>
</tr>
<tr><td align="center">Take the controls of any tank</td><td align="center">Train, upgrade and research</td></tr>
<tr>
<td><img src="docs/img/soldiers.jpg" alt="The four infantry roles of each team: rifleman, machine gunner, marksman and rocket trooper"></td>
<td><img src="docs/img/vehicles.jpg" alt="Harvester, scout car and battle tank, with a red tank alongside"></td>
</tr>
<tr><td align="center">Four infantry roles…</td><td align="center">…and three vehicles</td></tr>
<tr>
<td><img src="docs/img/cover.jpg" alt="A blue rifle squad behind sandbags at point B, pinned by a red gun tower"></td>
<td><img src="docs/img/touch-command.jpg" alt="Touch command view on a phone-sized screen"></td>
</tr>
<tr><td align="center">Pin them down, take cover…</td><td align="center">…on a desktop or a phone</td></tr>
<tr>
<td><img src="docs/img/touch-field.jpg" alt="Touch controls in the field: virtual stick, fire, aim and reload buttons"></td>
<td><img src="docs/img/map.jpg" alt="The whole map from above mid-game, with both bases, ore fields and capture points"></td>
</tr>
<tr><td align="center">A virtual stick in the field</td><td align="center">One mirrored map, three capture points</td></tr>
</table>

## What's in the game

| | |
|---|---|
| **Three maps** | Valley (open ground), River crossing (two fords and an island reached by bridges), Mountain pass (a ridge cut by three passes). Pick one on the start screen with the enemy's difficulty and commander, and play against one enemy or two allied ones (1v2). Hills and the ridge block sight. |
| **Map editor** | Shape the ground, paint water and cliffs, place bases, capture points, ore, sandbags, bridges, trees and rocks, with every edit copied to its twin spot (rotated about the centre, or mirrored north–south) so both sides stay fair. Ramps, plateaus with cliff edges, roughen and ground paint (roads, sand, rock, meadow), water at up to 8 levels, and small, standard or large maps. Exact values in a properties panel, box-select and group moves, copy and paste of objects and whole regions of terrain, a snapping grid and a top-down view. Unsaved work is kept per tab, saves never silently overwrite another tab's, and a failed edit is rolled back. A live map check uses the game's own pathfinding rules and can show where vehicles can't go. Play-test in one click; maps save in the browser and show up on the start screen. Share a map as a link that carries the whole map (no upload), or as a file that loads from the start screen. The shipped maps can be edited too. |
| **Economy** | Harvesters mine gold ore and unload at refineries. Build refineries beside any ore field to expand. Capture points A/B/C pay +2 credits/s each. Power plants keep the base running: outgrow your power and everything works at half speed. |
| **Base building** | Headquarters, power plant, refinery, barracks, vehicle factory, armory, gun tower, cannon tower, and walls with gates that open only for your side. Place them with a ghost preview that checks build radius, slope and overlaps. |
| **Upgrades** | Every structure has three levels. Upgrades unlock AT teams and battle tanks, speed up production, and harden defences. The armory researches four army-wide upgrades. |
| **Units** | Rifle squads (rifles, gunner, marksman), AT teams (rockets), engineers (capture weakened enemy structures, repair yours for free), harvesters, scout cars, APCs (carry a squad, whose riflemen fire from the ports; drive one with the squad aboard), battle tanks, artillery (shells what your side can see) |
| **Take control** | Double-click anything you own. Soldiers: WASD, aim down sights, recoil, semi- and fully-automatic weapons. Vehicles: drive and aim the turret. Your squad follows you, T sends it to your crosshair, and G makes it hold. |
| **Looks and feels** | Detailed models for every unit, structure and piece of scenery; sun-lit smoke, fire and dust; soldiers with a weapon per role, knee-bending walk cycles, raised weapons and aim tracking; glowing tracers, muzzle flashes that light the scene, impact sparks, layered synthesised gunfire; scorch marks where shells land, rubble where structures fall, soldiers thrown by blasts and tank turrets that pop |
| **Any device** | Keyboard and mouse, a controller (cursor-driven command view, twin-stick combat, light aim assist), or touch (tap, pinch, twist, virtual stick); the HUD adapts to whatever you used last |
| **Settings and alerts** | Look sensitivity per device, invert Y, shadows, render scale, volume, every keyboard key and controller button, and a southpaw stick swap, kept in the browser. Alerts ping the minimap, and Space jumps to them. |
| **Performance** | Units, structures and scenery are drawn instanced, with lighter copies far away. A battle with 186 units runs at about 60 frames a second on a laptop's built-in graphics (Intel Iris Xe). |
| **Sound** | Layered procedural gunfire, engines that rise with speed, wind, a distant-battle rumble, and spoken announcements ("Unit ready", "Base under attack"). No audio files. |
| **Orders** | Queue orders with Shift, save control groups with Alt + 1–9 (on a controller, LB and RB with X and the d-pad; on touch, the Queue and 1–4 buttons), and set each squad's stance: defensive, aggressive or hold fire. Every upgrade and research button says exactly what it changes. |
| **Tactics** | Machine guns, towers and blasts suppress infantry: pinned soldiers fire at half rate, slow down and dive behind rocks and sandbags, where they're 35% harder to hit. Flank them or bring a cannon. |
| **Pathfinding** | Size-aware routes on a 2 m clearance grid: tanks only take gaps they fit, and placement rules keep bases drivable. |
| **Fog of war** | Each side sees only what its units see. Unexplored ground is dark, ground out of sight is dimmed, and enemy structures appear once you find them. Hills and woods block sight: you see a few metres into a wood, not through it. Scout cars see furthest, and artillery shells whatever your side has spotted from up to 150 m. |
| **Enemy commander** | Follows a build order, expands, upgrades, raids capture points and defends its base. It scouts your base before attacking, then attacks in sieges: the wave masses out of tower range (sometimes in two prongs), tanks lead the push on the towers guarding your HQ, barracks or factory, and broken squads fall back to regroup. It repairs between waves, captures weakened structures with engineers, and breaks through walls. |
| **Learn and look up** | A guided tutorial match (ten steps from moving the view to winning a fight), and an encyclopedia of every unit, structure, research and rule with numbers from the game's own tables. |
| **Save and load** | Three save slots and an autosave; Continue picks up the latest, exactly where it was. |
| **Win** | Destroy or capture the enemy's HQ, barracks and vehicle factory (the HQ can only be destroyed). |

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
| [Decision records](docs/adr/README.md) | 60 ADRs with a relationship diagram and a template |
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
editor.html              the map editor page
css/style.css            HUD styling (css/editor.css: the editor's panels)
src/                     game code as native ES modules (no bundler)
  config.js              every tuning number: units, buildings, weapons, economy, AI
  engine.js world.js     renderer and lights · scenery, ore, nav grid, rays
  ground.js flags.js     the ground's textures · capture points
  terrain.js mapdata.js  terrain from map data · the map format
  maps/                  the shipped maps, as data
  editor/                the map editor: edits and checks, drawing, page and input
  state.js entities.js   shared state · spawning, damage, placement, levels
  sim.js ai.js           simulation tick · enemy commander
  player.js input.js     possession, viewmodel, camera · device-neutral actions, mouse, keyboard
  gamepad.js touch.js    controller · touch
  hud.js fx.js models.js HUD and minimap · effects and audio · low-poly meshes
tools/gen-docs.mjs       regenerates stat tables in docs from config.js
tests/                   Playwright smoke, orders, touch/controller, AI-vs-AI soak, navigation benchmark, screenshot and GIF capture
docs/                    design, balance, controls, architecture, ADRs, roadmap, testing
```

## Run locally

```bash
npx serve .            # or: python3 -m http.server 8000
```

ES modules don't load from `file://`, so use a server. Add `?speed=8` to fast-forward, or `?auto=1` to watch AI vs AI. The map editor is `editor.html` (or the Map editor button on the start screen). GitHub Pages serves `main` from the repository root.

**Tests:** `pip install playwright && python3 -m playwright install chromium`, then `python3 tests/smoke.py`, `python3 tests/orders_test.py`, `python3 tests/input_test.py` and `python3 tests/ai_vs_ai.py`. **Images:** `python3 tests/screenshots.py` (needs `ffmpeg` for the GIF). **Docs:** `node tools/gen-docs.mjs` after any change to `src/config.js`.

## License

MIT © 2026 Jeremy Anderson, see [LICENSE](LICENSE).
