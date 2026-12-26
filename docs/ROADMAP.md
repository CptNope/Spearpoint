# Spearpoint — roadmap

Status key: ✅ shipped · 🔵 in progress · 🟡 next · ⚪ planned · 💭 idea. Sizes: **S** under a session · **M** about one session · **L** several sessions.

## Now / next / later

| Shipped (v0.4 Tactics) | Shipped (v0.5 Combined arms) | Next (v0.6–v1.0) |
|---|---|---|
| ✅ **AI siege: grouped waves, retreat, tank-led assaults** (fixed pacing) | ✅ Power grid; ✅ engineers (capture, repair) | ✅ Settings, ✅ alerts, ✅ **instanced units** (1,227 → 47 draw calls), ✅ engines, ambience and voice lines |
| ✅ Suppression and cover; ✅ pathfinding rebuild; ✅ fair map | ✅ Walls and gates; ✅ APC | ✅ Maps, skirmish setup, difficulty; ✅ saves |
| ✅ Waypoint queues, control groups, stances, exact upgrade text; ✅ vehicle and structure repair; ✅ AI scouting and flanking | ✅ **Grid fog of war and artillery** | ✅ Terrain line of sight, AI personalities |

```mermaid
timeline
    title Spearpoint milestones
    v0.1 Squad prototype : Command view and possession : Squads follow whoever leads : Capture points and tickets
    v0.2 Base-building RTS : Harvesters and ore : Six structures with three levels : Research : Tanks, scouts, AT teams : Enemy commander AI
    v0.2.x Hardening : Generated docs and tests : Balance pass and AI research : Sustainable economy : Small fixes
    v0.3 Look, feel and input : New soldier and vehicle models : Viewmodels, aiming down sights, recoil : Tracers, impacts, layered sound : Controller and touch
    v0.3.1 Polish and images : Sight alignment and tracer fixes : Staged screenshots and gameplay GIF
    v0.4 Tactics : AI sieges, scouting and flanking : Pathfinding rebuild and fair map : Suppression and cover : Waypoints, control groups and stances : Repair
    v0.5 Combined arms : Power grid and engineers : Walls and gates : APC transport : Artillery and spotting
    v0.6 Feel and performance : Settings menu : Audio layers : Instanced infantry : Fixed timestep, seeded : Key rebinding : Battle feedback
    v0.7 Content : Skirmish setup, personalities, difficulty : Two more maps : Terrain sight : 1v2
    v1.0 Release : Saves : Tutorial mission : Encyclopedia : Map editor
```

## Dependencies between milestones

```mermaid
flowchart LR
    BAL[v0.2.x balance pass] --> SUP[v0.4 suppression and cover]
    SUP --> STANCE[v0.4 stances]
    WP[v0.4 waypoints and control groups] --> APC[v0.5 APC]
    FOG[Grid fog of war] --> ART[v0.5 artillery]
    PWR[v0.5 power grid] --> WALL[v0.5 walls and gates]
    INST[v0.6 instanced infantry] --> MAPS[v0.7 bigger maps]
    FIXED[v0.6 fixed timestep] --> SAVE[v1.0 saves and replays]
    FIXED --> MP[💭 co-op multiplayer]
    SET[v0.6 settings] --> REBIND[v0.6 control rebinding]
    MAPS --> SKIRM[v0.7 skirmish setup]
```

---

## v0.2 — Base-building RTS ✅

Shipped in PR #2. Harvesters and ore, six structures with three levels, research, production queues, scout cars, tanks, AT teams, possessing vehicles, grid A*, the enemy commander, and victory by destroying the HQ, barracks and factory.

## v0.2.x — Hardening ✅

| Item | Size | Status | Acceptance criteria |
|---|:-:|---|---|
| Docs overhaul: generated stat tables, balance, testing, controls, contributing, 18 ADRs, screenshots | M | ✅ | `node tools/gen-docs.mjs --check` passes in CI. Every Mermaid diagram parses. |
| Tests in the repo (`tests/`) and a docs workflow | S | ✅ | `python3 tests/smoke.py` and `tests/ai_vs_ai.py` pass locally. |
| Fix: damage tint stuck after returning to command view | S | ✅ | Tint clears on Tab. |
| **Balance: AT team vs tank** ([BALANCE.md](BALANCE.md#resolved-in-022)) | S | ✅ 0.2.2 | Tank DPS per credit against structures is at least the AT team's: **64 vs 60 per 1,000 credits ✅** |
| **Balance: scout car harassment** | S | ✅ 0.2.2 | A scout kills a harvester in under 60 s: **51 s ✅** |
| **AI research** | S | ✅ 0.2.2 | Both AIs research at least 2 items by 12:00: **all 4 by about 12:00 in 3 of 3 runs ✅** |
| **Match pacing** | S | ➡️ fixed in v0.4 | Three soak runs end between 10 and 25 minutes: **36:15, 37:33, 41:06, and no finish by 45:21 ❌** in 0.2.2. Fixed by the v0.4 AI siege work ([details](BALANCE.md#resolved-in-v04-ai-vs-ai-matches-ran-long)). |
| Economy: the map ran dry around minute 12–15 (found in soak logs) | S | ✅ 0.2.2 | Mined credits keep rising after minute 15: **✅ (fields 14k, regrowth 5/s)** |
| Fix: followers block the first-person view when turning in place | S | ✅ 0.2.2 | The formation faces your aim after you turn more than about 70°: **smoke test ✅** |
| Fix: oversized first-person arm model | S | ✅ 0.2.2 | Under 10% of the screen: **weapon and arm 1.8% ✅** |
| Confirmation before selling a structure | S | ✅ 0.2.2 | Two clicks to sell: **smoke test ✅** |

## v0.3 — Look, feel and input ✅

| Item | Size | Status | Acceptance criteria |
|---|:-:|---|---|
| Soldier models: knees, arms holding the weapon, a weapon per role, helmet, vest, pack | M | ✅ | Readable from the command view; 6 visible draw calls per soldier (was 7) with far more detail ([ADR 0020](adr/0020-merged-vertex-colour-models.md)) |
| Soldier animation: walk with knees, low-ready vs raised weapon, aim pitch, recoil, flinch | S | ✅ | Soldiers raise weapons and track targets up and down |
| Vehicle model refresh (tank, scout car, harvester) | S | ✅ | Hull, turret and barrel are one draw call each |
| Shooting feel: first-person viewmodels per role, aiming down sights, sway, bob, reload dip, marksman scope | M | ✅ | Weapon and arm under 10% of the screen at the hip; sights line up when aiming |
| Semi-automatic marksman rifle, rocket and cannon; empty click; reload sound | S | ✅ | One shot per press for semi-automatic weapons |
| Instanced glowing tracers, muzzle lights, impact sparks and puffs, layered synthesised gunfire | M | ✅ | One draw call for all tracers; one for all sparks |
| Controller: twin-stick field controls, command cursor that also presses HUD buttons, light aim assist | M | ✅ | `tests/input_test.py` controller checks pass ([ADR 0019](adr/0019-input-abstraction.md)) |
| Touch: tap, drag, pinch, twist, double-tap, long-press, virtual stick, field buttons, phone layout | M | ✅ | `tests/input_test.py` touch checks pass at 900×420 |

### v0.3.1 — Polish and images ✅

| Item | Size | Status | Acceptance criteria |
|---|:-:|---|---|
| Fix: aiming down sights left the rifle and LMG front posts about 65 px below the crosshair, and the launcher's sight block covered the centre | S | ✅ | The front post tip sits on the crosshair; the launcher sits bottom-right: **checked in rendered frames ✅** |
| Fix: tracers passing close to the camera drew as wide white slabs | S | ✅ | Width capped at about 0.25° of view: **thin streaks in the first-person shot ✅** |
| Fix: the touch command card clipped its hint on short phone screens | S | ✅ | Full hint visible at 900×420: **touch-command image ✅** |
| Staged screenshots: a frozen match, units placed by hand, fixed-frame steps (`G.frozen`, `G.photo`, `__spearpointDebug.step`) | S | ✅ | The same shot every run; no pause label or damage vignette in any image |
| New images: hero, soldier and vehicle lineups, firefight, a 3-second gameplay GIF; every image regenerated | S | ✅ | Every image in `docs/img/` is referenced from the docs |

## v0.4 — Tactics ✅

| Feature | Size | Status | Why | Acceptance criteria |
|---|:-:|---|---|---|
| **AI siege behaviour** (first) | M | ✅ | Waves streamed into towers one group at a time. | Waves gather at a forward rally and attack together ✅. Squads under 30% strength retreat ✅ and regroup. Tanks lead assaults on tower lines ✅. **Three soak runs end between 10 and 25 minutes: 17:42, 16:20, 14:37 ✅**, and 34 of 36 in a larger sample ([BALANCE.md](BALANCE.md#resolved-in-v04-ai-vs-ai-matches-ran-long), [ADR 0022](adr/0022-ai-siege.md)) |
| Suppression meter | M | ✅ | Gunners and towers should pin infantry, which rewards flanking. | Suppressed infantry fire at half rate ✅ and move at 60% speed ✅, with a HUD icon (amber chevrons, "Pinned down") ✅. Possessed units get a screen-edge effect instead ✅. Pinned soldiers also dive for cover ([ADR 0025](adr/0025-suppression-and-cover.md)) |
| Cover objects | M | ✅ | Rocks and sandbags should matter. | Units within 2 m of cover facing the threat take 35% less hit chance ✅. Rocks around points count ✅; sandbag arcs added at every point and in the field |
| **Pathfinding rebuild** (added) | M | ✅ | Units got stuck on buildings and trees; A\* had never worked (swapped heap arguments). | Benchmark arrival 100% for rifle squads, tanks and scout cars (was 100 / 75 / 72%), 0 failed searches (was 64%) ([ADR 0024](adr/0024-navigation-rebuild.md)) |
| **Fair map** (added) | S | ✅ | Red's base sat 10 m higher, and red won 68% of AI-vs-AI matches once paths worked. | Terrain and scenery point-symmetric; 36 matches: blue 17, red 19 ([ADR 0026](adr/0026-fair-map.md)) |
| Shift-queued waypoints | S | ✅ | A standard RTS expectation. | Shift + right-click appends orders ✅, and they show as a chain on the overlay ✅ (numbered; the army list shows the count) |
| Control groups (Ctrl+1…9) | S | ✅ | Faster multi-squad command. | Groups survive deaths ✅ and appear in the army list ✅. Alt + 1–9 also assigns, because Chrome keeps Ctrl + number for tabs outside full screen |
| Squad stances | S | ✅ | Ambushes and guarding. | Aggressive ✅, hold fire ✅, and defensive (returns to its position after chasing) ✅. Your squads only |
| **Exact upgrade text** (added) | S | ✅ | Upgrade buttons said "+40% damage" at every level, and research text was typed separately from the numbers the code used. | Every upgrade and research button lists its exact before → after values, worked out from config.js by `src/effects.js`; the docs tables use the same code ([ADR 0027](adr/0027-effects-from-config.md)) |
| Repair | M | ✅ | A credit sink and comebacks. | Repair toggle on structures (cost per health point) ✅: 2% of health per second at 0.25 credits per health point, stops when full, pauses without credits; the button states the exact rate and cost. Vehicles repair near a factory ✅ (free, 2.5%/s within 25 m). The AI repairs structures away from fighting |
| AI flanking | M | ✅ | Waves are predictable. | Waves split into two prongs about 40% of the time ✅ (40% of waves with 4+ squads; 21 of 75 launches in a sample). The second prong swings about 40° round the objective and clears its own side's towers ([ADR 0028](adr/0028-ai-scouting-and-flanking.md)) |
| AI scouting | S | ✅ | The AI currently "knows" where your base is. | The AI sends a scout first ✅ (a rifle squad, then a scout car) and only targets structures it has spotted ✅. Both AIs find the enemy base in about 80 s in soak runs |

## v0.5 — Combined arms ✅

| Feature | Size | Status | Notes |
|---|:-:|---|---|
| **Power grid** | M | ✅ | Power plants; structures run at 50% speed when power is short (classic C&C tension). Shipped: supply and draw per structure, half output below half health, meter and build-menu power, placement warning, the AI builds plants ahead of need ([ADR 0029](adr/0029-power-grid-and-engineers.md)) |
| **Engineers** | M | ✅ | Capture enemy structures and repair friendly ones in the field. Shipped: capture below 50% health (one engineer used, HQ excluded), free repair of structures and vehicles, idle auto-repair. The AI repairs with them and captures siege objectives (holding fire so they survive); an engineer you control captures with F |
| **Walls and gates** | M | ✅ | Drag to build. They mark the nav grid. Shipped: 2 m segments laid by two clicks or a drag; gates that open for their own side only (a clearance map per team); a warning, not a refusal, when walls seal you in; the AI breaches walls on its way ([ADR 0030](adr/0030-walls-gates-and-ai-capture.md)) |
| **APC** | L | ✅ | Carries one squad. A possessed squad leader can mount and dismount with F. Shipped: board by right-click or F, Unload button, orders to a riding squad drive its APC, passengers bail out hurt when it's destroyed; the AI uses one as its engineers' taxi ([ADR 0031](adr/0031-apc-transport.md)) |
| **Artillery** | M | ✅ | Long range and needs spotting. Arrives with **grid fog of war**, which replaces the proximity model in ADR 0014. Shipped: a 4 m visibility grid per side drawn on the ground and minimap; artillery that fires at what its side can see or has spotted, 35–150 m, aimed by camera pitch when you drive it ([ADR 0032](adr/0032-grid-fog-and-artillery.md)) |

## v0.6 — Feel and performance ✅

| Feature | Size | Notes |
|---|:-:|---|
| **Instanced infantry** | L | ✅ One `InstancedMesh` per body part per team. Target: under 400 draw calls at the population cap. Shipped for vehicles too: about 190 units on the field went from **1,227 draw calls to 47** ([ADR 0034](adr/0034-instanced-units.md)) |
| **Fixed 30 Hz timestep with interpolation** | M | ✅ Supersedes ADR 0013. Shipped with a seeded simulation: the same seed plays the same match, drawn or not ([ADR 0037](adr/0037-fixed-timestep-and-seeded-simulation.md)). Unblocks replays and saves. |
| **Settings menu** | S | ✅ Sensitivity, invert Y, shadow quality, render scale, volume, all stored in localStorage. Opens from the start screen and on pause; controller-navigable ([ADR 0033](adr/0033-settings-and-alerts.md)) |
| **More audio** | M | ✅ Engines, ambience, short voice lines ("Unit ready", "Base under attack"). Builds on the layered gunfire from v0.3 ([ADR 0021](adr/0021-weapon-feel.md)). Shipped: four engine voices on the nearest vehicles, wind by camera height, a distant-battle rumble, spoken alerts through the browser's speech, all procedural ([ADR 0035](adr/0035-soundscape.md)) |
| **Control rebinding and sensitivity** | S | ✅ Sensitivity per device and invert Y shipped with Settings. Keyboard rebinding shipped: 18 actions, swaps on a clash, kept with the settings ([ADR 0036](adr/0036-key-rebinding-and-battle-feedback.md)). Controller button remapping followed in v0.7 ([ADR 0040](adr/0040-controller-remapping.md)). |
| **Alerts** | S | ✅ Minimap pings, and the space bar jumps to the last alert. Shipped: located alerts for attacks, losses, units ready and squads under fire; Space or a click on the toast jumps there, again for older ones ([ADR 0033](adr/0033-settings-and-alerts.md)) |
| **Hit decals, rubble, better deaths** | M | ✅ Visual feedback. Shipped: scorch marks where shells land, rubble where structures fall (one draw call each), soldiers falling away from the hit or thrown by blasts, tank turrets popping ([ADR 0036](adr/0036-key-rebinding-and-battle-feedback.md)) |

## v0.7 — Content ✅

| Item | Size | Notes |
|---|---|---|
| **Skirmish setup screen** | M | ✅ Map, difficulty (4 levels), enemy commander (4 personalities or random, revealed at the end) and starting credits, kept between matches ([ADR 0038](adr/0038-skirmish-setup-and-ai-personalities.md), [ADR 0039](adr/0039-maps-river-and-pass.md)). 1v2 is its own item. |
| **AI personalities** | M | ✅ Balanced, Turtle, Rusher, Tech: each a plan (build order, wave timing and size, army mix), tuned until no plan wins more than about 60% against another ([ADR 0038](adr/0038-skirmish-setup-and-ai-personalities.md)) |
| **Difficulty** | S | ✅ Easy, Normal, Hard, Brutal: how often the AI thinks, when it attacks, its fire rate against you and its income, each stated on screen |
| **Two more maps: a river crossing and a mountain pass** | L | ✅ A winding river crossed at two fords and by bridges to an island ([ADR 0043](adr/0043-river-island-bridges-and-water.md)), and a ridge cut by three passes; impassable water and cliffs on the nav grid; chosen on the setup screen ([ADR 0039](adr/0039-maps-river-and-pass.md)) |
| **Terrain blocks sight** | M | ✅ Hills, the ridge and river banks block sight on the fog grid, so fog and fire agree; towers see over low crests ([ADR 0041](adr/0041-terrain-sight.md)) |
| **1v2** | L | ✅ Three teams on two sides: allies share sight, gates and points; bases side by side on any map; each enemy mines 55% in 1v2 ([ADR 0042](adr/0042-one-versus-two.md)) |
| **Controller button remapping** | S | ✅ 25 actions, swaps on a clash, Start and panel navigation fixed so you can't lock yourself out, a southpaw stick swap, PlayStation names ([ADR 0040](adr/0040-controller-remapping.md)) |

## v1.0 — Release 🟡

| Item | Size | Notes |
|---|---|---|
| **Save and load** | M | ✅ Three slots and an autosave every 3 minutes; save from the pause panel, load there or from the start screen, **Continue** for the latest. A whole-match snapshot, so a loaded game carries on tick for tick as the original would have ([ADR 0044](adr/0044-save-and-load.md)) |
| **Tutorial mission** | M | ✅ A guided Valley match against a passive enemy: ten steps from moving the view to clearing an enemy team off point C, instructions for each device, an objective marker, each step linked to the encyclopedia ([ADR 0046](adr/0046-tutorial-mission.md)) |
| **In-game encyclopedia** | S | ✅ 31 entries in four tabs (units, structures, research, how it works), every number worked out from `config.js`, firepower bars; from the start screen, the pause panel, or the **?** on the command card ([ADR 0045](adr/0045-encyclopedia-from-config.md)) |
| **Map editor** | L | ✅ Players' own maps: terrain, water and cliff brushes, ore, cover, bridges and scenery, mirrored by default; a live map check with the game's reach rules and an overlay of where vehicles can't go; browser saves, file export/import, a game-file export for the shipped maps, and play-test. Maps became data first ([ADR 0050](adr/0050-maps-as-data.md), [ADR 0051](adr/0051-map-editor.md)) |
| **Release checklist** | S | ⚪ The [manual checklist](TESTING.md#manual-checklist-before-a-release) on real hardware: a timed human match, 1v2 by hand, a phone and a controller |

(Touch controls shipped early, in v0.3.)

## Ideas 💭

- Co-op command: one player commands while the other takes control of units (WebRTC, needs determinism)
- Hero units with abilities
- A day/night cycle that changes vision ranges
- ~~Map editor exporting JSON~~ (shipped in 1.0.0-alpha.12, ADR 0051)
- ~~Map sharing in the game (a code or link instead of a file)~~ (map links and Load map file, ADR 0052); maps of other sizes

---

## Known issues and tech debt

Honest list, roughly by impact. Each has an owner milestone.

| # | Issue | Where | Impact | Plan |
|---|---|---|---|---|
| 1 | ~~AT team outclasses the tank, and the scout car can't raid~~ | `config.js` | — | ✅ Fixed in 0.2.2 |
| 2 | ~~Infantry aren't instanced, so draw calls grow with army size~~ | `models.js` | — | ✅ Fixed in v0.6: 47 draw calls with about 190 units (ADR 0034) |
| 3 | ~~The simulation isn't deterministic (variable `dt`, `Math.random`)~~ | `main.js`, `sim.js` | — | ✅ Fixed in 0.6.0: fixed 30 Hz tick and seeded randomness (ADR 0037). Cross-browser is #54 |
| 4 | ~~Enemy structures are visible in 3D before they're scouted~~ | `sim.js` / ADR 0014 | — | ✅ Fixed in v0.5: unknown enemy structures aren't drawn (ADR 0032) |
| 5 | ~~Followers stand in front of you in first person after you turn in place~~ | `player.js` | — | ✅ Fixed in 0.2.2 |
| 6 | ~~AI shots ignore cover once a target is chosen~~ | `sim.js` `fireAt` | — | ✅ Fixed in v0.4: cover cuts AI hit chance by 35% |
| 7 | Harvesters sharing a refinery earn less each: one earns 900 a minute, four together 3,070 (85% of 4 × 900) | `sim.js` | — | Measured in 1.0.0-alpha.9 and left alone: a dock queue (one harvester claims the dock, the rest wait 16 m back) earned 2,940–3,060, no better, so jostling isn't the cost. Unloading time grows in step with the number of harvesters, which points at shared fields and travel. Building a second refinery near another field is the answer, and the AI already does |
| 8 | ~~The nav grid closed narrow gaps between trees~~ | `world.js` | — | ✅ Fixed in 1.0.0-alpha.10: clearance is measured from each obstacle's real edge. Every 3–8 m tree gap is open to a soldier on all three maps, and 48 of 54 5–8 m gaps to a tank (before: 34 gaps closed to soldiers, 40 to tanks). 2.6–2.9 m gaps still don't fit a soldier with margin ([ADR 0049](adr/0049-exact-obstacle-edges-and-infantry-avoidance.md)) |
| 9 | AI raiders stay at captured points once every point is taken | `ai.js` | Low | Tried in 1.0.0-alpha.13: sending them back to the army made matches longer (27 of 36 on target against 30), probably because unheld points change hands and keep the losing side's income up. Standing on a point is holding it, so they stay |
| 10 | ~~No settings (sensitivity, invert Y, graphics)~~ | — | — | ✅ Fixed in v0.6 (ADR 0033) |
| 11 | Pointer lock can be refused in embedded viewers | `input.js` | Low: drag-to-look fallback exists | Document only |
| 12 | ~~Selling has no confirmation~~ | `input.js` | — | ✅ Fixed in 0.2.2 (two clicks) |
| 13 | ~~No touch support~~ | — | — | ✅ Touch and controller support in v0.3 |
| 14 | ~~First-person arm model is oversized~~ | `player.js` | — | ✅ Fixed in 0.2.2 |
| 15 | ~~AI-vs-AI matches stall at 36–45 minutes~~ | `ai.js` | — | ✅ Fixed in v0.4 by AI sieges and working pathfinding: 36 of 36 matches in 10–25 min |
| 16 | ~~The AI never researches~~ | `ai.js` | — | ✅ Fixed in 0.2.2 (`res:` build-order steps) |
| 17 | ~~The map ran out of ore around minute 12–15~~ | `config.js` | — | ✅ Fixed in 0.2.2 |
| 18 | Player-vs-AI match length hasn't been measured | — | Unknown | Release checklist: time a real match |
| 19 | The first-person weapon can clip into walls and rocks when you stand right against them (no separate viewmodel pass) | `player.js` | Cosmetic | With the viewmodel pass (#26) |
| 20 | ~~No control rebinding or sensitivity settings for any device~~ | — | — | ✅ Sensitivity and invert Y in v0.6 (ADR 0033); keyboard rebinding in 0.6.0-alpha.4 (ADR 0036). Controller remapping is #52 |
| 21 | Touch box-select needs the Box select toggle; there's no two-finger box gesture | `touch.js` | Low | Revisit after playtests on phones |
| 22 | Touch and controller haven't been tested on real devices, only emulated | — | Unknown | Release checklist: play one match on a phone and with a controller |
| 23 | ~~Aiming down sights didn't line the sights up with the crosshair~~ | `player.js` | — | ✅ Fixed in 0.3.1 |
| 24 | ~~Tracers passing the camera drew as wide slabs~~ | `fx.js` | — | ✅ Fixed in 0.3.1 |
| 25 | ~~The touch command card clipped its hint on short screens~~ | `css/style.css` | — | ✅ Fixed in 0.3.1 |
| 26 | In first person, the upper arms of the shared rig show at the screen edges when aiming down sights | `models.js`, `player.js` | Cosmetic | Later: render the viewmodel in its own pass |
| 27 | ~~The AI knows where every enemy structure is without scouting~~ | `ai.js` | — | ✅ Fixed in v0.4: AI scouting |
| 28 | ~~Match randomness isn't seeded, so a single soak match can't be replayed exactly~~ | — | — | ✅ Fixed in 0.6.0: `?seed=N` replays a match (ADR 0037) |
| 29 | Attack-move now passes structures with rifles instead of halting: players who relied on rifles stopping at buildings will notice | `sim.js` | Low | Watch playtest feedback; an attack order still targets a building |
| 30 | ~~A\* pathfinding never found a path (heap arguments swapped since v0.2); units walked straight at their goal~~ | `world.js` | — | ✅ Fixed in v0.4 (ADR 0024) |
| 31 | ~~A harvester could loop a few metres short of a crowded dock, freezing that side's income~~ | `sim.js`, `world.js` | — | ✅ Fixed in v0.4: final approach to tight targets |
| 32 | ~~The map wasn't mirrored: red's base sat 10 m higher~~ | `world.js` | — | ✅ Fixed in v0.4 (ADR 0026) |
| 33 | ~~Units didn't steer around each other, only pushed apart~~ | `sim.js` | — | ✅ Fixed for infantry in 1.0.0-alpha.10: soldiers step around a unit stopped, slow or oncoming ahead. Three squads each way head-on in the open used to lock (none crossed in 2 minutes); they now cross in 11.5 s. Vehicles keep straight steering, which worked better for them in tests ([ADR 0049](adr/0049-exact-obstacle-edges-and-infantry-avoidance.md)) |
| 34 | The AI doesn't use cover on purpose: only pinned soldiers seek it | `sim.js` | Low | Later: cover-seeking for defensive stances |
| 35 | ~~The number keys selected squads in creation order while the army list numbered them by type~~ | `input.js`, `hud.js` | — | ✅ Fixed in v0.4: both use `listOrder()` |
| 36 | ~~`node --check` on a plain `.js` file here exits 0 even on a syntax error (no package.json, so Node guesses the module type)~~ | tooling | — | ✅ CI already copies files to `.mjs`; CONTRIBUTING now says to check the same way |
| 37 | ~~On a phone, the armory's command card showed about one research button at a time~~ | `css/style.css` | — | ✅ Fixed in 1.0.0-alpha.5: on short touch screens research buttons sit three to a row with a one-line summary (the full breakdown is in the encyclopedia) |
| 38 | ~~Queued orders and control groups were keyboard and mouse only~~ | `touch.js`, `gamepad.js` | — | ✅ Fixed in 1.0.0-alpha.5: controller hold LB + X queues, RB / LB + d-pad save and recall groups 1–4; touch has a Queue toggle and group buttons 1–4 (tap recalls, long-press saves) |
| 39 | ~~Tank and AT team buttons always looked locked ("Needs … level 2") even after the upgrade, though clicking them worked~~ | `hud.js` | — | ✅ Fixed in v0.4: the card and the queue share `canEnqueue()` |
| 40 | ~~A defensive squad whose chase ended by reaching the enemy's last position stayed there instead of returning~~ | `sim.js` | — | ✅ Fixed in v0.4 |
| 41 | ~~The AI's scout heads for the mirror of its own base first~~ | `ai.js` | — | ✅ Fixed in 1.0.0-alpha.13: where the mirror guess is wrong (a player's map that isn't mirrored, or 1v2) it scouts the enemies' start positions first, which a player can see on the map. Shipped 1v1 matches play exactly as before |
| 42 | ~~The AI never uses engineers to capture, only to repair~~ | `ai.js` | — | ✅ Fixed in v0.5: engineers follow sieges and capture the objective (6 of 24 matches) |
| 43 | ~~An engineer you control can't capture~~ | `player.js` | — | ✅ Fixed in v0.5: F (controller A, touch Capture) |
| 44 | Two of 48 AI-vs-AI matches ended under 10 minutes (shortest 8:12), after one side lost an early fight; the previous minimum was 9:45. Not linked to power | `ai.js` | Low | Watch in the next soak batches |
| 45 | ~~The AI never built walls or gates~~ | `ai.js` | — | ✅ Fixed in 1.0.0-alpha.7: the Turtle walls in, an arc across its approach with a gate in the middle and the ends open ([ADR 0048](adr/0048-personality-tactics.md)) |
| 46 | When breaching, the AI breaks the wall segment most directly on its way, not the weakest one (it ignores a gate that would fall sooner) | `ai.js` | Low | Revisit after playtests |
| 47 | ~~Passengers can't fire from an APC (no firing ports)~~ | `sim.js` | — | ✅ 1.0.0-alpha.14: up to four passengers with small arms fire from the ports at 60% accuracy and can't be shot while they ride; rocket soldiers can't |
| 48 | ~~The AI used its APC only to carry engineers~~ | `ai.js` | — | ✅ Fixed in 1.0.0-alpha.7: the Rusher keeps an assault APC that rides one squad of each wave to its target ([ADR 0048](adr/0048-personality-tactics.md)) |
| 49 | ~~Sight isn't blocked by hills or trees (the fog grid has no line-of-sight occlusion)~~ | — | — | ✅ Hills, ridges and banks block sight since 0.7.0-alpha.4 (ADR 0041). Trees still don't: #59 |
| 50 | ~~The AI used artillery lightly (8–14 shells a match) and never placed spotters~~ | `ai.js` | — | ✅ Fixed in 1.0.0-alpha.7: the Tech commander keeps two artillery pieces and a scout car that spots for them during sieges; about 35 shells a match ([ADR 0048](adr/0048-personality-tactics.md)) |
| 51 | Voice lines use the browser's speech synthesis, so the voice varies by system (and some have none); there's no positional (stereo) audio | `soundscape.js` | Low | A recorded voice pack and panning, if assets are added |
| 52 | ~~Controller buttons can't be remapped (only keys can)~~ | — | — | ✅ Fixed in 0.7.0-alpha.3 (ADR 0040) |
| 53 | ~~Scorch marks and rubble ignored fog, so one made out of sight showed dimly under the shroud~~ | `fx.js` | — | ✅ Fixed in 1.0.0-alpha.9: marks made where your side can't see wait until it does, keeping the age they'd have had |
| 54 | Determinism holds within one browser engine; `Math.sin`, `Math.atan2` and friends may differ in the last bit between engines, so the same seed can drift between, say, Chrome and Firefox | `sim.js`, `ai.js` | Low until multiplayer | Replace transcendental calls in the simulation with fixed implementations before co-op |
| 55 | ~~Since the fixed tick, sieges got slower: 16 of 24 soak matches in 10–25 minutes, median 21.6~~ | `sim.js` | — | ✅ Fixed in 0.6.1: harvesters drove home with partial loads (they checked for mining before braking). Now 24 of 24, median 15.3; fire rates unchanged |
| 56 | ~~Towers are poor value: the cannon tower (750) lost to a single battle tank (1,000) in about 20 s~~ | `config.js` | — | ✅ Fixed in 1.0.0-alpha.4: the cannon tower hits vehicles 2.6× (was 1.1×) and has 1,450 health (was 1,300). One beats one tank, two tanks beat it (`tests/tower_test.py`); infantry and the gun tower unchanged. The gun tower already beat a rifle squad (and two) once powered: the "47 vs 150 damage per second" comparison was at point-blank range |
| 57 | ~~Terrain doesn't block line of sight or fog: units either side of the mountain ridge see each other when in range~~ | — | — | ✅ Fixed in 0.7.0-alpha.4 (ADR 0041) |
| 58 | Changing map on the start screen reloads the page, because the world is built at load | `config.js`, `skirmish.js` | Low: about a second | Rebuild the world in place if maps multiply |
| 59 | ~~Trees don't block sight on the fog grid (they do block shots), so you can see into a wood you can't shoot into~~ | `fog.js` | — | ✅ 1.0.0-alpha.14: woods thin sight out by how much of each cell the crowns cover; you see a few metres in, not through, and over the canopy from 9 m above it |
| 60 | Long matches (about 1 in 12 past 30 minutes) are even midgames, not a stalled attacker: in every long soak match both commanders kept launching waves, and the end came within 0–5 minutes of the loser's army falling | `ai.js` | Low | Re-described in 1.0.0-alpha.6 after reading the soak logs; the original "one side stops attacking" wasn't borne out. Seven ideas for shortening them made no difference that held up (ADR 0064). Revisit if a human match drags |
| 61 | ~~In 1v2 the two AI commanders didn't coordinate~~ | `ai.js` | — | ✅ Fixed in 1.0.0-alpha.6: a commander targets its ally's objective, joins a gathering attack early with a smaller wave, and the two assaults go in together. Joint attacks 41% → 85–97% of enemy assaults, with blue's results unchanged ([ADR 0047](adr/0047-allied-commanders-attack-together.md)) |
| 62 | 1v2's difficulty (each enemy mines 55%) was calibrated against an AI defender, not a person | `skirmish.js` | Medium | Release checklist: play 1v2 on Normal |
| 63 | ~~The Rusher beat every other plan 67–75%; Balanced was the weakest~~ | `config.js`, `ai.js` | — | ✅ Fixed in 1.0.0-alpha.8. Two causes: saving for a tank stopped the barracks at two squads, so tank-leaning plans fielded half an army (about 16 infantry at 10:00 against the Rusher's 30–37); and the Rusher's second refinery came third in its build order, giving it 4 harvesters by 6:00 to Balanced's 2. The barracks now keeps three squads and trains with a tank's price to spare; the Rusher builds its refinery after its armory. Every pairing now 42–67% |
| 64 | ~~Since the alpha.8 rebalance, fewer AI-vs-AI matches land in 10–25 minutes (27 of 36, River 6 of 12)~~ | `config.js`, `ai.js` | — | ✅ Resolved by the River's point move (alpha.11): 31 of 36 on target on current code (River 10, Valley 10, Pass 11 of 12), the same with the new scouting. What remains is the long tail of the old stalemate: 55–60% of waves break without razing a structure (now in the AI log) |

## Risks

| Risk | Likelihood | Impact | Mitigation |
|---|:-:|:-:|---|
| Frame rate collapses with large armies on laptops | Medium | High | Measure on real hardware now; instancing in v0.6; a lower population cap as a stopgap |
| jsDelivr outage or a breaking change in the Three.js URL | Low | High | Version pinned (0.160.0); a fallback message after 12 s; can vendor `three.module.js` into the repo if needed |
| Balance changes break the AI's build order | Medium | Medium | AI-vs-AI soak tests after every config change ([BALANCE.md](BALANCE.md#balance-test-procedure)) |
| Circular module imports break on a refactor | Low | Medium | Rule: no cross-module calls at import time (ADR 0003); the smoke test catches load errors |
| Scope creep (vehicles, maps, multiplayer) | High | Medium | Milestones with acceptance criteria; nothing starts before its dependencies |

## Targets

| Metric | Target | Current |
|---|---|---|
| Frame rate (1080p, integrated GPU, 150 units) | ≥ 50 fps | Not yet measured (CI renders in software) |
| Draw calls at the population cap | < 400 after instancing | ✅ 47 with about 190 units on the field (v0.6 instancing, ADR 0034) |
| Game JavaScript | < 250 KB unminified | About 130 KB |
| Time to playable on broadband | < 3 s | Three.js is 1.27 MB raw (258 KB gzipped) plus about 130 KB of game code |
| AI-vs-AI match length | 10–25 min game time | ✅ median 17.6 min, 62 of 72 on target, blue 42 / red 30 (1.0.0-alpha.20, 24 seeds on each map) |
| Pathfinding (nav benchmark) | Every unit type arrives | ✅ 100% for rifle squads, tanks and scout cars; 0 failed searches |
