# Spearpoint — architecture

Static site, native ES modules, Three.js 0.160 from jsDelivr through an import map. No bundler, no npm install, no build step: GitHub Pages serves the repo as-is. The reasons are in [ADR 0002](adr/0002-three-js-static-site.md) and [ADR 0003](adr/0003-es-modules-without-bundler.md).

## File layout

| Path | Responsibility |
|---|---|
| `index.html` | HUD markup, start and end screens, import map, entry script |
| `css/style.css` | All HUD styling |
| `src/config.js` | **Every tuning number**: weapons, units, squads, vehicles, buildings, upgrades, research, economy, AI build order |
| `src/engine.js` | Renderer, scene, camera, sky, lights, math helpers, material cache |
| `src/world.js` | The match's terrain (built by `terrain.js` from the map's data, ADR 0050), scenery, ore fields, capture points, obstacles, nav grid + A* (a clearance map per team, so gates open for one side), ray queries |
| `src/terrain.js` | Terrain from map data (ADR 0050): heights, water, cliffs, bridges, the queries on them (`hgt`, `groundY`, `terrainBlocked`, `sightY`, `groundColor`) and the ground, water and bridge meshes. Shared by the game and the map editor |
| `src/mapdata.js` | The map format (ADR 0050): packing heights and bitsets, `checkMap`, which validates a map read from a file, a link or the browser, and map links (ADR 0052): `encodeLink` and `decodeLink` |
| `src/maps/*.js` | The shipped maps (Valley, River crossing, Mountain pass) as map data |
| `editor.html`, `css/editor.css` | The map editor page (ADR 0051) |
| `src/editor/edit.js` | The editor's edits and checks, without DOM: brushes, objects and their mirror twins, undo, the clearance map and the map check |
| `src/editor/view.js` | The editor's drawing: the map's meshes, objects, labels, brush rings, the impassable-ground overlay, the camera and ground picking |
| `src/editor/editor.js` | The editor page: panels, dialogs, mouse/touch/keyboard input, saving, files and play-test |
| `src/fog.js` | Grid fog of war: each side's 4 m visibility grid, stamped by rays that terrain blocks (ADR 0041), `visibleTo`, the fog texture on the ground and the minimap shroud (ADR 0032) |
| `src/settings.js` | Player settings: defaults, localStorage, applying them (pixel ratio, shadows, volume) and the settings panel (ADR 0033) |
| `src/instancing.js` | Instanced drawing of units and structures: part placeholders, one InstancedMesh per geometry, the per-frame flush, wrecks leaving the pools (ADR 0034, 0056) |
| `src/scenery.js` | Trees, rocks, ore crystals and sandbags: only those in view, with a lighter copy far away; plain shapes until the detailed models load ([ADR 0060](adr/0060-scenery.md)) |
| `src/ground.js` | The ground's material: grass, dirt, rock and sand textures over `terrain.js`'s colours ([ADR 0061](adr/0061-ground.md)) |
| `src/flags.js` | What a capture point looks like, in the game and the editor (ADR 0061) |
| `src/bridges.js` | Builds the bridges from boards, beams and stone ([ADR 0063](adr/0063-bridges.md)) |
| `src/glb.js` | Reads the detailed models for `art.js` and the editor |
| `src/art.js` | Loads the detailed models in `assets/models` and swaps them into the pools by part name, with team paint in the shader (ADR 0057); soldiers and weapons with a lighter copy for far away (ADR 0058) |
| `src/skirmish.js` | The skirmish setup: the start-screen panel, the saved choice, URL overrides, and each AI side's plan (`aiParams`), fire and income factors (ADR 0038) |
| `src/tutorial.js` | The tutorial: ten steps (instructions per device, a done check that reads the state, an encyclopedia link), the step card, the objective ring, the finish screen; sets up the enemy AT team on point C (ADR 0046) |
| `src/codex.js` | The encyclopedia: `entries()` works out 31 entries from config (plain data), the panel, keyboard and controller navigation, opening from the command card's **?** (ADR 0045) |
| `src/save.js` | Save and load: the whole-match snapshot and its encoding (ids for references, keys for config), `restore`, the slots in localStorage and the save rows in the pause panel and start screen (ADR 0044) |
| `src/rng.js` | The simulation's seeded random generator (sfc32): `R()`, `rr(lo, hi)`, seed and state for saves (ADR 0037) |
| `src/bindings.js` | Keyboard and controller bindings: 18 keyboard actions (`is`, `down`) and 25 controller actions (`btn`), names for the HUD (Xbox or PlayStation), binding with swaps on a clash, the southpaw translation `phys` (ADR 0036, ADR 0040) |
| `src/soundscape.js` | Continuous audio: four engine voices on the nearest vehicles, wind, the distant-battle rumble, and spoken announcements (ADR 0035) |
| `src/state.js` | The shared state object `G`, small selectors, and power accounting (`powerOf`, `supplyOf`) |
| `src/models.js` | Merged vertex-coloured models for soldiers (and their first-person rigs), vehicles; buildings and placement ghosts ([ADR 0020](adr/0020-merged-vertex-colour-models.md)) |
| `src/entities.js` | Spawning, damage (with where the hit came from), death and the death pose it picks, building placement rules, levels, transports (`board`, `unload`: riding soldiers leave `G.units`) |
| `src/sim.js` | The simulation tick: movement, harvesting, combat, projectiles, construction, production, repair, power (`powerTick`: half speed when short), engineers (`engineerTick`: capture and free repair), capture points, spotting (fog of war for you; `b.spotted[team]` memory for both sides, which is all the AI may plan with) |
| `src/effects.js` | Exact upgrade and research effects worked out from config, for the command card and the docs ([ADR 0027](adr/0027-effects-from-config.md)) |
| `src/ai.js` | Enemy commander: economy, build order, production, defence, raids and sieges (also drives blue with `?auto=1`) |
| `src/player.js` | Possession, direct control of soldiers and vehicles, first-person viewmodel and aiming down sights, recoil, aim assist, the camera rig |
| `src/input.js` | Device-neutral actions (`clickAt`, `commandAt`, `boxSelect`, placement), keyboard and mouse, HUD buttons, device switching ([ADR 0019](adr/0019-input-abstraction.md)) |
| `src/gamepad.js` | Controller: command cursor that also presses HUD buttons, twin-stick field controls |
| `src/touch.js` | Touch gestures, action bar, virtual stick and field buttons |
| `src/hud.js` | DOM HUD, overlay canvas, minimap, toasts |
| `src/fx.js` | Instanced tracers and sparks, muzzle lights, impacts, explosions, debris, order pings, layered synthesised audio ([ADR 0021](adr/0021-weapon-feel.md)); instanced scorch marks and rubble ([ADR 0036](adr/0036-key-rebinding-and-battle-feedback.md)) |
| `src/puffs.js` | Smoke, fire, dust and flashes: sun-lit sprites in one sorted draw call; the sheet comes from `tools/fx/puffs.py` ([ADR 0059](adr/0059-smoke-and-fire.md)) |
| `src/main.js` | Boot, initial bases, main loop, end of match |
| `tools/bake_maps.py` | One-off: baked the old procedural maps into map data (ADR 0050); kept for the record |
| `tools/build_itch.py` | Packs `dist/spearpoint-itch.zip` for itch.io, with three.js inside |
| `tools/gen-docs.mjs` | Regenerates stat tables in the docs from `config.js` ([ADR 0018](adr/0018-generated-stat-tables.md)) |
| `tests/` | Playwright smoke test, touch and controller test, AI-vs-AI soak test, screenshot capture ([ADR 0017](adr/0017-testing-strategy.md)) |
| `.github/workflows/docs.yml` | CI: checks the generated tables are current and the JavaScript parses |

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
    world --> engine & flags & terrain[terrain.js] --> mapdata
    terrain --> ground
    main --> art --> glb & ground
    config[(config.js)] --> mapdata[(mapdata.js + maps)]
    state[(state.js)]
    sim & ai & entities & hud & player & input --> config & state
```

`state.js` is a leaf, and `config.js` imports only the map data (`src/maps/` and `mapdata.js`, which import nothing). Cycles (for example `hud ↔ sim`) are safe because no module calls into another at import time; everything runs from `main.js` after all modules have loaded.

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
    RAF->>In: command-view pan
    loop while a whole 1/30 s tick is banked (frame time × speed)
        RAF->>Sim: remember poses → possessed unit input & firing
        RAF->>Sim: unit AI → separation → buildings → projectiles → capture → spotting → ore → the dead
        RAF->>AI: enemy commander tick (and blue with ?auto)
        RAF->>RAF: check victory / defeat
    end
    RAF->>Sim: renderSync: draw units, buildings, shells part of the way to the next tick
    RAF->>Cam: target pose for the current mode, fly-to blend, FOV, shadow follow
    RAF->>R: fx update, WebGL render, overlay canvas
    RAF->>R: HUD panels at 5 Hz, crosshair + minimap every frame
```

The simulation always steps exactly 1/30 s. Each frame banks its time (times `?speed`) and spends it in whole ticks, then draws everything interpolated between the last two ticks. A frame more than 0.1 s behind drops the rest, so a slow machine plays in slow motion. Pause stops the ticks but keeps drawing ([ADR 0037](adr/0037-fixed-timestep-and-seeded-simulation.md)).

**Teams and sides.** A team owns things (units, structures, credits, an AI commander); a side fights. You are team 0 and side 0; every other team is side 1 (`side()` and `foe()` in `config.js`). Fog, spotted flags, nav clearance maps and capture points are per side, so allies share them; economy and AI plans are per team ([ADR 0042](adr/0042-one-versus-two.md)).

**Nothing drawn may change the match.** Anything random that affects the outcome draws from the seeded generator in `rng.js` (`R()`, `rr(lo, hi)`); visual randomness uses `Math.random`. Drawing code (`renderSync`, `syncUnit`, `buildingVisual`, death poses) only writes to meshes and its own visual fields. `tests/determinism_test.py` checks both.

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

Rebuilt in v0.4 ([ADR 0024](adr/0024-navigation-rebuild.md)), in `world.js`:

```mermaid
flowchart LR
    OBS[addObs / removeObs] -->|exact distance to each edge| CLR[(CLR clearance<br/>chamfer distance)]
    TB[(water, cliffs,<br/>map edge: 2 m cells)] -->|lazy rebuild| CLR
    CLR --> REG[(regions per<br/>size class)]
    Q[findPath x,z → x,z, radius] --> SC{size class}
    SC --> R1{target in the<br/>same region?}
    REG --> R1
    R1 -->|no| RT[nearest reachable cell]
    R1 -->|yes| LOS{straight line<br/>clear?}
    RT --> LOS
    LOS -->|yes| OUT[waypoints]
    LOS -->|no| AS[A* on typed heap<br/>+ wall-distance cost] --> SP[string-pull] --> OUT
    RT -.->|target open but tight| FA[final approach leg] --> OUT
```

- **Grid:** 2 m cells (220 × 220).
- **Clearance:** each cell near a round obstacle (tree, rock, sandbag, structure, wall, gate) starts from its exact distance to that obstacle's edge; a cell whose centre is inside one is blocked. Water, cliffs and the map edge are blocked whole cells. A chamfer distance transform spreads the distances outward, and rebuilds lazily after an obstacle is added or removed (a few milliseconds). Measuring from real edges keeps 3–8 m gaps between trees open ([ADR 0049](adr/0049-exact-obstacle-edges-and-infantry-avoidance.md)).
- **Size classes:** infantry plan with 0.6 m clearance. Vehicles use their radius plus 0.3 m, so a tank only routes through gaps it fits.
- **Regions:** connected regions are labelled per size class. An unreachable target becomes the nearest reachable cell, so there's no whole-map search and no straight-line fallback into a wall.
- **Final approach:** if a target is open but too tight for the unit (a refinery dock), the path ends with one straight leg to it, and collision stops the unit where it touches.
- **Search:** A* uses a typed-array binary heap, an octile heuristic and no corner cutting. A soft cost keeps paths about 2.5 m off walls when there's room. String pulling uses clearance-aware line checks.
- **Movement:**
  - Infantry step around a unit stopped, slow or oncoming just ahead in their lane, on the side away from it if that side is open (`avoid`, using an 8 m grid of units rebuilt each tick). Vehicles steer straight.
  - Pairwise separation between units (vehicles push infantry, not the other way round) and push-out from obstacles.
  - A unit that gets no closer for 1.5 s replans; a stuck vehicle reverses and turns first.
  - After 4 failures (6 for vehicles) the unit pauses 2.5 s and replans from where it stands. It keeps its order.
- **Placement** keeps bases navigable:
  - Structures stay 6 m apart and off trees, rocks and sandbags.
  - `wouldCutOff` refuses any spot that would cut a building exit, a refinery dock or a nearby ore field off from the HQ for the widest vehicle.
- **Counters:** `G.nav` (searches, failures, milliseconds, stuck replans, give-ups, seconds blocked) feeds `tests/nav_bench.py`.

Why a grid rather than a navmesh: [ADR 0006](adr/0006-grid-astar-navigation.md), amended by ADR 0024.

## Combat resolution

- **AI shots** roll to hit from weapon accuracy, distance falloff, movement and target class. A miss still draws a tracer to a scattered point.
- **Player shots** are ray casts from the crosshair against units (head, chest and legs spheres for infantry; one sphere per vehicle), buildings, terrain and obstacles.
- **Projectile weapons** (rockets, shells) fly visibly and deal damage on arrival. Splash damage hits enemy units within the splash radius with linear falloff.
- **Suppression** ([ADR 0025](adr/0025-suppression-and-cover.md)): every round that lands, hit or miss, and every blast, adds suppression to enemy infantry nearby (`suppressAt`). It fades 1.2 s after the fire stops. At 50% an AI-controlled soldier is pinned: half fire rate, 60% speed, and it heads for cover on the far side from the shooter (`findCover`). Your possessed soldier only gets a darkened screen edge (`#supfx`).
- **Cover:** `inCover` checks for a rock or sandbag within 2 m that lies toward the shooter. AI shots against a soldier in cover hit 35% less often. Player shots need no special case: low sandbags block the ray physically.
- Why AI and player shots work differently: [ADR 0016](adr/0016-asymmetric-combat.md). The same hit-chance formula feeds the DPS tables in [BALANCE.md](BALANCE.md).

## Input

```mermaid
flowchart LR
    KBM[Keyboard + mouse<br/>input.js] --> ACT
    TOUCH[Touch<br/>touch.js] --> ACT
    PAD[Controller<br/>gamepad.js] --> ACT
    ACT[Actions: clickAt · commandAt · boxSelect · placement] --> SEL[Selection & orders]
    KBM & TOUCH & PAD --> AN[G.input analog state<br/>G.yaw · G.pitch · G.firing · G.fireQueued]
    AN --> PU[playerUpdate: possessed soldier or vehicle]
    PAD -.->|cursor presses HUD buttons| HUD[HUD]
    KBM & TOUCH & PAD -.->|last device used| DEV[body.dev-kbm / dev-touch / dev-pad]
```

The last device used sets a class on `<body>` that switches HUD hints, the touch overlays and the controller cursor. Browsers send emulated mouse events after a touch, so the mouse handlers ignore input for 900 ms after a touch.

## Where to change what

| I want to… | Change | Then |
|---|---|---|
| Tune a number (damage, cost, speed, build time) | `src/config.js` only | `node tools/gen-docs.mjs`, then the AI-vs-AI soak test |
| Add an infantry role | `INFANTRY` + `WEAPONS` in config, the role's gun in `makeInfantry` (`models.js`) | Add it to a squad `roster` |
| Add a squad type | `SQUADS` in config, its key in the barracks' `trains` list | HUD and AI pick it up; to make the AI train it, update `aiTick` |
| Add a vehicle | `VEHICLES` (+ weapon) in config, a branch in `makeVehicle`, the key in the factory's `builds` | Check the possession camera heights in `player.js` |
| Add a structure | `BUILDINGS` + `BUILD_MENU` in config, a branch in `makeBuilding` | Behaviour goes in `buildingTick` (`sim.js`); the AI uses it once it's in `AI.buildOrder` |
| Add research | `RESEARCH` in config, its effect where the stat is read (for example `dmgMult` in `entities.js`) | The HUD lists it automatically |
| Change a tutorial step | Its entry in `STEPS` (`src/tutorial.js`): text per device, `done` check, marker and encyclopedia link | `python3 tests/tutorial_test.py` plays it through |
| Describe a unit or structure for players | Its `ABOUT` line in `src/codex.js` (a new squad, vehicle or structure needs one); numbers come from config on their own | `python3 tests/codex_test.py` |
| Change the AI build order | `AI.buildOrder` (`'up:x'` means upgrade) | Soak test |
| Change what an upgrade or research does | The numbers in `BUILDINGS` / `RESEARCH` (config); the button text and the docs follow on their own. A new kind of effect needs a case in `src/effects.js` | `python3 tests/orders_test.py` and `node tools/gen-docs.mjs` |
| Change how the AI attacks | Siege numbers in `AI` (config); objective, rally and target choice in `military()` (`ai.js`) | `python3 tests/ai_vs_ai.py --runs 12` and compare the spread ([ADR 0022](adr/0022-ai-siege.md)) |
| Add a HUD panel | Markup in `index.html`, styles in `css/style.css`, render in `hudSlow()` or `hudFast()` | Use `pointerdown` delegation for buttons ([ADR 0012](adr/0012-dom-hud.md)); controller cursor and touch then work automatically |
| Add a command | An action in `input.js` | Bind it for keys (`input.js`), the controller (`gamepad.js`) and touch (`touch.js`), and list it in CONTROLS.md |
| Change a soldier's look or weapon | `WEAPON` / `bodyGeo` in `models.js` (muzzle points are used by the sim) | Check first person (the viewmodel uses the same rig; `HIP` and `ADS` offsets are in `player.js`) |
| Add simulation state | Keep it on units, squads, structures or `G` if you can; anything module-level needs a getter and setter in `src/save.js` | `python3 tests/save_test.py` (a loaded game must match the original) |
| Record a decision | Copy `docs/adr/0000-template.md` | Add it to the ADR index and its diagram |

## Rendering budget

| Thing | Draw calls | Notes |
|---|---|---|
| Terrain | 1 | 110 × 110 segments, vertex colours, flat shading |
| Trees, rocks, ore crystals | about 10 | `InstancedMesh` (3 tree parts, rocks, 6 ore fields) |
| Each infantry soldier | 6 visible | 2 thighs, 2 shins, body, aiming rig; each merged from many vertex-coloured parts. Not instanced yet ([known issue #2](ROADMAP.md#known-issues-and-tech-debt)) |
| Each vehicle | 3–8 | Hull, turret and barrel are merged; wheels stay separate so they can spin |
| Each structure | 8–15 | Plus a scaffold outline while building |
| Tracers | 1 | One `InstancedMesh` of glowing streaks, up to 320 in flight |
| Sparks | 1 | One `InstancedMesh`, up to 240 |
| Muzzle lights | 0 extra | A fixed pool of 3 point lights (the light count never changes, so no shader recompiles) |
| Explosions and smoke | pooled | Spheres reused from a pool |
| Shadows | about 2× the casters | One 2048² shadow map following the camera. Its coverage widens with zoom (50–150 m). |

## Tooling and tests

```mermaid
flowchart LR
    CFG[src/config.js] -->|import| GEN[tools/gen-docs.mjs]
    GEN -->|rewrites gen blocks| DOCS[docs/GAME_DESIGN.md<br/>docs/BALANCE.md]
    GEN -->|--check| CI[GitHub Actions docs.yml]
    SRC[src/*.js] -->|node --check| CI
    H[tests/harness.py] --> SMOKE[tests/smoke.py]
    H --> SOAK[tests/ai_vs_ai.py]
    H --> INPUT[tests/input_test.py]
    H --> SHOTS[tests/screenshots.py]
    H --> NAV[tests/nav_bench.py]
    SHOTS --> IMG[docs/img/*.jpg<br/>gameplay.gif]
```

The browser tests need Python 3, Playwright and a Chromium/Chrome binary. They serve the repo through Playwright's request routing, so no web server is needed. Details are in [TESTING.md](TESTING.md).

## Developer and test options

| URL option | Effect |
|---|---|
| `?speed=N` | Runs the simulation N times faster (1–16) |
| `?auto=1` | The AI also plays blue, which gives a hands-off AI-vs-AI match for balance testing |
| `?fast=1` | Draws nothing and steps whole 1/30 s ticks, up to 64 per frame: a whole AI-vs-AI match takes seconds ([ADR 0023](adr/0023-fast-soak-runs.md)) |
| `?vs=1v2` | Two allied enemy commanders (ADR 0042); per-side AI options as `?ai2=` `?diff2=` |
| `?map=valley` / `river` / `pass` | The map for one match (ADR 0039); otherwise the one saved by the setup panel |
| `?diff=` `?ai=` `?credits=` | Skirmish setup for one match; per side with `?ai0=` `?ai1=` `?diff0=` `?diff1=` (ADR 0038) |
| `?tutorial=1` | Starts the tutorial straight away (with `map=valley&vs=1v1&credits=2000`); no enemy commander, no saving. `G.tutStep` is the current step (ADR 0046) |
| `?load=1` / `2` / `3` / `auto` | Loads that save instead of starting a match; the address is then tidied (ADR 0044) |
| `?haltAt=N` | Freezes the match on exactly tick N |
| `?seed=N` | Seeds the match, so the same seed plays the same AI-vs-AI match again; `G.seed` shows the current one ([ADR 0037](adr/0037-fixed-timestep-and-seeded-simulation.md)) |

`window.__spearpoint` exposes the state object `G`. `window.__spearpointDebug` holds helpers for the tests and the screenshot script:

| Hook | What it does |
|---|---|
| `project(x, y, z)` | World position to screen coordinates |
| `padCursor` | The controller's virtual cursor |
| `step(dt, n)` | Advances a frozen world by `n` ticks (default 1/30 s each): player, simulation, drawing and effects, without the AI commander |
| `spawnSquad`, `spawnVehicle`, `placeBuilding`, `possess`, `syncUnit`, `groundY` | Stage a scene by hand |
| `POINTS` | Capture points, including their marker meshes |
| `vm` | The live first-person `HIP` and `ADS` offset tables, for tuning the sight picture from the console |

Setting `G.aiDebug = [{}, {}]` before a match makes each commander publish its siege phase and the siege itself (`G.aiDebug[team].sg`), and log siege events to `G.aiLog`.

`G.tick` counts simulation ticks, and `G.haltAt = N` freezes the match on exactly tick N, for comparing runs.

Two state flags exist for the screenshot script. `G.frozen = true` stops the world without showing the pause label. `G.photo = { pos, look, fov }` replaces the camera with a free one. Neither is reachable from normal play. See [TESTING.md](TESTING.md).
