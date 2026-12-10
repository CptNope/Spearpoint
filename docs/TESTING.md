# Spearpoint — testing

Spearpoint is tested by playing it: a scripted player session and a full AI-vs-AI match, both in a headless browser ([ADR 0017](adr/0017-testing-strategy.md)). On top of that, CI checks that the generated docs are current and that every module parses.

```mermaid
flowchart LR
    subgraph CI["Every push (CI)"]
      A[node --check src/*.js] --> B[gen-docs --check]
    end
    subgraph PR["Before merging a gameplay change"]
      C[tests/smoke.py] --> D[tests/ai_vs_ai.py ×1–3]
    end
    subgraph REL["Before a release"]
      E[Manual checklist] --> F[tests/screenshots.py if visuals changed]
    end
```

## Setup (once)

```bash
pip install playwright
python3 -m playwright install chromium      # or point SPEARPOINT_CHROME at an installed Chrome
```

| Variable | Purpose |
|---|---|
| `SPEARPOINT_CHROME` | Path to a Chrome or Chromium binary (default: Playwright's bundled Chromium) |
| `SPEARPOINT_THREE` | Path to a local `three.module.js` 0.160.0, for offline runs (default: fetch from jsDelivr). If jsDelivr isn't reachable and this isn't set, the page fails to load with `THREE.WebGLRenderer is not a constructor`. |

The harness serves the repo from disk through Playwright's request routing at `http://spearpoint.test/`, so **no web server is needed**. Web fonts are blocked in tests, and their load errors are ignored.

## The tests

| Command | What it does | Time | Passes when |
|---|---|---|---|
| `python3 tests/smoke.py` | Places a factory, waits for construction, upgrades it, builds a tank, takes control of it, drives and fires, switches to first person and back, takes control of a soldier, turns in place (the formation should swing behind), sells with two clicks, checks a harvester delivery | about 3–5 min | All 15 checks pass with no console errors |
| `python3 tests/orders_test.py` | With real mouse and keyboard input: number keys follow the army list, Shift + right-click queues orders and the squad works through them, H clears the queue, Alt + 4 saves a group and 4 recalls it (even after a casualty), stance buttons, hold fire doesn't shoot, defensive chases and returns, the gun tower's upgrade button states exact numbers, the tank and AT team buttons lock and unlock with their requirement and credits, and structure repair states its cost, charges 0.25 per health point and stops when full | about 1–2 min | 23 of 23 checks pass with no console errors |
| `python3 tests/combined_arms_test.py` | Power: the meter, build-menu power tags, the placement warning, short power halving training speed, a plant restoring it, a damaged plant's half output and its upgrade text. Engineers: the barracks button, a capture order by right-click that waits above 50% and captures below it (one engineer used, the structure joins your grid), no capture of the HQ, free repair by right-click at 15 per second per engineer, idle auto-repair of a nearby tank, and F capture by an engineer you control (control passes to the other engineer). Walls: two clicks and a drag lay 2 m segments at 20 credits each, a gate snaps onto the wall and replaces the segments under it, the gate is open to our tanks and closed to the enemy on the nav grid and physically, and a ring of walls reports the barracks sealed in while other structures still place APC: the factory button, boarding by right-click (soldiers leave the field but still count toward army size), the army list, orders to the riding squad driving the APC, Unload from the card, passengers bailing out hurt, and F to board (you drive) and unload (you step out). It polls for HUD and game-loop conditions rather than waiting fixed times. Firing ports (#47): riflemen in an APC fire from four ports and hit targets in range, can't be shot while riding, and rocket soldiers don't fire from inside | about 2 min | 46 of 46 checks pass with no console errors |
| `python3 tests/fog_artillery_test.py` | Fog: the ground and minimap are clear at your base and shrouded at the enemy's, the enemy HQ isn't drawn until found, a rifle squad doesn't see 80 m but a scout car does, explored ground stays explored, found structures stay known out of sight. Artillery: locked at factory level 1, holds fire on unspotted structures and shells spotted ones from 130 m, nothing inside 35 m, camera pitch sets 35–150 m, a fired shell lands at the marker; scorch marks and rubble made out of sight wait until your side sees the spot | about 1 min | 17 of 17 checks pass with no console errors |
| `python3 tests/settings_alerts_test.py` | Settings: the panel from the start screen, sliders, checkbox and select changing and applying (no shadows, half render scale, inverted look), kept after a reload, Restore defaults, P opening it as the pause screen and Resume. Alerts: a structure under attack, Space jumping to it, one under-fire alert per squad, Space stepping newest then older, toasts click-through with a mouse and tappable on touch, Space centring on the selection with no recent alerts | about 1 min | 19 of 19 checks pass with no console errors (10 controls (southpaw included) in the panel) |
| `python3 tests/perf_test.py` | Rendering cost: about 190 units on the field draw in under 400 draw calls (47 today), one body drawn per visible soldier, enemy soldiers out of sight and APC passengers not drawn, a destroyed tank leaving the instance pools as a darkened wreck | about 30 s | 6 of 6 checks pass with no console errors |
| `python3 tests/audio_test.py` | Soundscape, read from the live audio graph: wind at the start, an engine voice for a nearby tank rising in pitch and volume when it moves, always a voice for the vehicle you drive, the battle rumble swelling with shooting and fading, "Base under attack" once within its throttle, "Unit ready", mute silencing the layers, the voice toggle and ambience slider. Speech goes to a fake engine that records lines | about 40 s | 11 of 11 checks pass with no console errors |
| `python3 tests/determinism_test.py` | The same seed plays the same AI-vs-AI match: twice without drawing, and once drawn at the browser's own frame rate, every unit, building, credit, capture point and the generator's state match at tick 4,500 (2.5 minutes). A different seed differs. A machine gunner fires 30 rounds in 3 s at a 0.1 s rate. A frame a quarter of the way to the next tick draws a quarter of the move, and a jump isn't slid across. Game time is exactly ticks / 30 | about 40 s | 11 of 11 checks pass with no console errors |
| `python3 tests/economy_test.py` | Seed 3 AI-vs-AI to 5 minutes: the latest unloads are all full loads and each side has mined at least 4,000. A harvester staged arriving in ore still rolling brakes and mines instead of leaving with a partial load | about 15 s | 5 of 5 checks pass with no console errors |
| `python3 tests/versus_test.py` | 1v2: three teams with the enemy bases side by side and refineries facing their ore; you against both, the enemies allied; allied squads don't shoot each other but both engage yours; shared sight; a point's income split between the enemies; their ore at 55%, yours unchanged; one enemy beaten doesn't end it, both does, and the end screen names both. 1v1 by default, and the Opponents row reloads into 1v2; and in a 12-minute AI-vs-AI 1v2 run, both enemy commanders launch joint attacks on a shared target | about 1–2 min | 15 of 15 checks pass with no console errors |
| `python3 tests/sight_test.py` | Pass: at the foot of the ridge none of the far side is visible, the ground behind is, the ground at an eye's feet always is, an enemy over the ridge is neither seen nor in line of fire, stamping both sides under 8 ms. River: the water and far bank are visible from the bank. Valley: a crest hides the hollow beyond from below but not from its top, and a gun tower sees over it. Woods (#59): you see the edge of a wood and a few metres in, not deep in or through it; open ground beside it at the same distance stays visible; a lone tree hides nothing behind it; from a plateau 16 m up you see over the canopy; an enemy deep in a wood is hidden | about 25 s | 19 of 19 checks pass with no console errors |
| `python3 tests/pad_remap_test.py` | With an emulated controller: the Controller section lists 25 actions with their buttons, pressing a pad button binds it and the field action that had it swaps, the command view's buttons are unaffected, Start cancels, binding with the pad alone keeps the focus on the row, bindings and southpaw are kept after a reload (the stick clicks swap with the sticks), the new button reloads in play, southpaw moves the soldier with the right stick, the help line follows, Restore defaults, PlayStation names on a PlayStation controller | about 25 s | 13 of 13 checks pass with no console errors |
| `python3 tests/maps_test.py` | Each of the three maps by `?map=`: terrain and impassable ground mirror through the centre, a tank path base to base on open ground, exactly three crossings at least 12 m wide on river and pass (open all the way on the valley), points and ore on open ground, no building on water or cliffs but fine on the bank, a soldier you drive stopping at the edge. River: every point above the water, the bridge decks above the deep channel, the island reached by bridge and the fords at A and C, no building on a bridge, the depth-shaded water darkened by fog. Map data (ADR 0050): heights and bitsets survive packing, the shipped maps pass the map check, a base off the map is refused, a map kept in the browser is listed and loads with its own terrain and trees, a save on a deleted map reads as empty, on a map with the enemy base off the mirror line the enemy's scout heads for your real start (#41), 1v2 bases get level pads clear of trees. The setup panel's map row: picking one reloads into it; the end screen names it | about 60 s | 39 of 39 checks pass with no console errors |
| `python3 tests/editor_test.py` | The map editor (ADR 0051): opens a shipped map, mirrored, with a clear map check and every tool; raise lifts the brush spot and its mirror only, undo restores; water over lowered ground is deep, cliffs block, both mirrored; ore, bases, point A/C, sandbags, bridges and trees placed or moved in mirrored pairs, B held at the centre, deleting takes the twin, mirroring off places one; a base walled in by cliffs is an error; a 4 m gap passes soldiers but not vehicles, a 12 m gap passes both, the overlay marks the gap, a map saved with errors is a draft kept out of the game; real mouse input raises ground as one undo step and drags point A with C mirrored; save, export a map file and a game file, refuse a broken import, import a good one as unsaved; play-test opens the game on the map with the edited terrain, the start screen lists it as yours and its Map editor button opens it, and a match runs | about 60 s | 36 of 36 checks pass with no console errors |
| `python3 tests/editor_robust_test.py` | Map editor robustness (ADR 0053). Symmetry: mirror north–south twins brushes, ore, bases and sandbag facing across the midline, snaps a rock placed just off it, keeps point A on it, and is recognised as mirror (not rotate); a shipped map opens as rotate. Fuzzing: 3,000 seeded random and hostile edits (NaN, infinities, far off the map, negative sizes) in each of rotate, mirror and off keep the map valid, heights in range, everything on the map and the symmetry kept; undo then redo gives exactly the same map; under 25 ms an edit. A stroke that fails part-way is rolled back to the exact heights and the next stroke works. Two tabs: the second opens the same map, the first is told when it's saved there, saving over it asks, "keep both" saves a copy; another tab's unsaved work is listed and recovered from Open; a reload brings the tab's own draft back; a full storage is reported when saving and as no backup. A map named with markup is valid and shows as text on the start screen and in the editor, running nothing; eleven kinds of damaged map are refused with a reason. A saved game of the wrong shape reads as empty; one damaged inside starts a fresh match with a note | about 90 s | 37 of 37 checks pass |
| `python3 tests/links_test.py` | Map links and map files (ADR 0052): every shipped map survives the link round trip exactly, in under 20 KB; a link cut short or not a map link is refused with the reason; a play link opens the game on its map with its own terrain, rewrites the address to `?map=custom:<id>`, keeps one copy in your maps and says so, and survives a reload; a damaged link is explained on the start screen; Load map file refuses a broken file and plays a good one; the editor's Share is refused while the map check has errors, gives a play link and an editor link, warns that they're too long for Discord, and both links work | about 40 s | 21 of 21 checks pass with no console errors |
| `python3 tests/skirmish_test.py` | The setup panel: 3 maps, 1 or 2 opponents, 4 difficulties, 5 commanders and 3 credit levels with the defaults selected, choosing selects, each row explains the choice, kept after a reload. At Deploy: credits on both sides, the enemy's plan from personality and difficulty, fire and income factors, a Hard enemy earning 360 for a 300 load. Random picks one of the four, hidden, and the end screen reveals it | about 20 s | 14 of 14 checks pass with no console errors |
| `python3 tests/feedback_test.py` | Rebinding: the Keyboard section lists 18 actions, binding a key, the swap message when another action has it, two actions from different views sharing a key, reserved keys refused, Escape cancelling, bindings kept after a reload, the new key walking and reloading in play (the old one doing nothing, the arrows still working), the help line showing the bound keys, Restore defaults. Feedback: a big ground blast leaves a scorch mark (a small one or an air burst doesn't), a destroyed structure leaves rubble (a sold one doesn't), soldiers shot from one side fall the other way, blasts throw soldiers clear of the burst, everyone ends up lying down, wrecked tanks jolt or pop their turret and the turret comes back down | about 45 s | 20 of 20 checks pass with no console errors |
| `python3 tests/input_test.py` | Touch (900×420 phone with emulated touches: tap, long-press, pinch, drag, double-tap, virtual stick, look, field buttons, placement) and controller (fake gamepad: cursor, select, order, take control, move, look, fire, view, back, build) | about 3–5 min | All 29 checks pass with no console errors |
| `python3 tests/ai_vs_ai.py [--runs 3] [--strict] [--render] [--log]` | Two AIs play full matches in fast mode (no rendering, whole 1/30 s ticks, 48×) and the script reports how many end in 10–25 minutes. `--render` plays one drawn match at 16× instead; `--log` prints economy, armies and siege phases each game minute | about 1–3 min (`--render`: 5–12 min) | Every match ends within 60 minutes of game time with no console errors. `--strict` also fails any match outside 10–25 minutes. About 1 match in 30 still runs a little long, so `--strict` occasionally fails on a single long game: use it as an alarm and re-run before concluding anything |
| `python3 tests/screenshots.py [part]` | Regenerates the 13 images and `gameplay.gif` in `docs/img/`. Most are staged: a frozen match with units placed by hand and advanced in fixed frames, so each run frames the same shot. The command-view shots come from a live AI-vs-AI match. `part` is `staged`, `lineups`, `fight`, `cover`, `touch` or `live` | about 3–5 min | Images written with no console errors (needs `ffmpeg` for the GIF) |
| `python3 tests/nav_bench.py [--matches 3]` | Freezes an AI-vs-AI match at about 10:00 with both bases built up. Sends 14 rifle squads, 8 tanks and 6 scout cars on fixed-seed courses across it, unarmed and invulnerable. Reports arrivals, give-ups, route efficiency, squad cohesion and `G.nav` counters | about 2–5 min | Every unit type arrives at 100%, with no failed searches (a regression otherwise) |
| `python3 tests/save_test.py` | Saved mid-match and loaded in a fresh browser, the game matches the original tick for tick (valley 1v1 at 2:00 → 2:30, river 1v2 at 6:00 → 6:30). Then the menus: no saves listed at first, three slots in the pause panel, saving fills a slot, the start screen lists it with Continue, Continue loads the map, credits, control groups and the soldier you drove, the address is tidied, autosave after 3 minutes, saves from another version ignored, a refused save reported | about 2 min | 14 of 14 checks pass with no page errors |
| `python3 tests/movement_test.py` | On each map, every 3–8 m gap between trees is open to a soldier (85%+) and 5–8 m gaps to a tank (80%+); three rifle squads each way cross head-on in the open and through a 6 m gap within 30 s; two tanks each way through a 10 m gap within 40 s | about 1 min | 6 of 6 checks pass with no page errors |
| `python3 tests/tactics_test.py` | Fast AI-vs-AI against Balanced: the Turtle walls in by 12:00 (15+ segments and a gate, 40+ m out), the Rusher's APC drops a squad by 14:00, the Tech commander spots and its artillery fires by 16:00 without building more than eight scout cars, and Balanced does none of these. Each tactic runs on pinned seeds that show it; a change to the AI's opening can move them, so re-pick them by running seeds 1–8 (each tactic shows in about 2 of 8) | about 3–4 min | 4 of 4 checks pass |
| `python3 tests/parity_test.py` | Controller: RB steps on release; LB + X queues; RB + d-pad saves group 1 and LB + d-pad recalls it; the d-pad doesn't zoom with a modifier held; a modifier used in a combination doesn't also step; the help line lists them. Touch (900×420): Queue on queues taps, off replaces; long-press group 2 saves, tap recalls; the armory's four research buttons fit the card | about 30 s | 16 of 16 checks pass with no page errors |
| `python3 tests/tower_test.py` | Staged duels against a lone powered enemy tower, three seeds each: one cannon tower beats one battle tank, two tanks beat it, a gun tower beats a rifle squad, a tank beats a gun tower | about 2–3 min | 4 of 4 checks pass |
| `python3 tests/tutorial_test.py` | Plays the tutorial through with real keys and clicks where a step teaches them: the start screen's Tutorial button starts it on the Valley at step 1 of 10; instructions for each device; panning, pressing 1, right-clicking point B, a power plant, queuing a squad, taking B, F and Tab, clearing and taking C each advance a step; More about this opens the entry and pauses; the enemy commander doesn't build; no saving or autosave; the finish screen and Leave go to the start screen | about 1–2 min | 22 of 22 checks pass with no page errors |
| `python3 tests/codex_test.py` | The encyclopedia: opens from the start screen and the pause panel; 4 tabs with 8, 10, 4 and 9 entries; all 31 render with their name and no missing values; costs, vehicle health and requirements match config; artillery's minimum range, the barracks' upgrade levels, the rifle squad's soldiers, research's exact changes and the firepower bars; arrow keys and the d-pad move through entries and tabs, Esc and B close; the command card's **?** opens the selected squad's or structure's entry and pauses until it closes; Esc from the pause panel returns to it; fits a 900×420 phone | about 30 s | 20 of 20 checks pass with no page errors |
| `node tools/gen-docs.mjs --check` | Verifies the stat tables match `config.js` | < 1 s | Exit code 0 |

Run the Python tests from anywhere: they find the repo root themselves.

### Reading the soak log

```json
{"time": 369, "credits": [238, 567], "mined": [11336, 7458],
 "blue": "hq re2 ba2 fa2 gt re ar ct gt", "red": "hq re ba2 fa2 gt re ar ct gt",
 "blueArmy": "18inf 4harv 0tank 0scout", "redArmy": "18inf 4harv 0tank 0scout",
 "research": [["infWeapons"], []], "over": false, "defeated": [false, false],
 "siege": ["assault:9", "-"]}
```

Structures use their first two letters, with the level appended and `*` while under construction. `siege` (with `--log`) is each side's siege phase and squad count, or `-` when it has none. Things to watch:

- `mined` flat for 3+ game minutes means the economy has stalled (harvesters or expansion are broken).
- No `fa2` by about 4 minutes means the AI isn't following its build order.
- Empty `research` past 12 minutes is a regression (fixed in 0.2.2).
- A `siege` phase stuck on `assault` for many minutes means a siege isn't progressing. Freeze the match and inspect the squads: `G.aiDebug[team].sg` holds the siege, and `G.aiLog` lists its launches, assaults, target changes and call-offs.
- For pacing, look at the spread over many matches, not one: 12 runs take a few minutes in fast mode ([ADR 0023](adr/0023-fast-soak-runs.md)).
- No tanks by about 7 minutes means the tank/saving deadlock is back.

## Manual checklist (before a release)

Play one real match against the AI on real hardware, with the developer tools console open.

- [ ] The start screen renders; Deploy works; there are no console errors
- [ ] Place every structure type; an invalid spot turns the ghost red and the card says why
- [ ] Shift+click places a second tower; Esc and right-click cancel placement
- [ ] Train a rifle squad; set a rally point; the squad walks there
- [ ] Upgrade the barracks to L2 → the AT team unlocks; upgrade the factory to L2 → the tank unlocks
- [ ] Research one item and see the effect (for example health bars grow with Body armour)
- [ ] Cancel a queued item and get a full refund; selling needs a second click, then gives a partial refund
- [ ] Right-click an ore field with a harvester selected and it goes there
- [ ] Take control of a soldier: WASD, sprint, aim, fire, reload, V, T, G, Q/E all work
- [ ] Take control of a tank and a scout car: drive, steer, aim the turret, fire, V
- [ ] Take control of a harvester: mine by stopping in ore, unload on a dock
- [ ] Let the soldier you control die, and control passes to a squadmate
- [ ] Ctrl+right-click attack-move; right-click an enemy structure to attack it
- [ ] Minimap: click to look, right-click to move
- [ ] Survive the first AI wave (around 3:20–5:00)
- [ ] Destroy the enemy HQ, barracks and factory and the Victory screen appears
- [ ] Play a few minutes with a controller: cursor, build menu, take control, fire
- [ ] Play a few minutes on a phone in landscape: tap, pinch, double-tap, virtual stick, Full screen (known issue #22)
- [ ] Note the frame rate with both armies large (the targets are in the [roadmap](ROADMAP.md#targets))
- [ ] Save mid-match, reload the page, Continue, and play on
- [ ] Play the tutorial start to finish on each device you have
- [ ] Open the encyclopedia with the **?** on a selected unit, read an entry, close it, and the match carries on
- [ ] Note the match length (player vs AI hasn't been measured yet; known issue #18)
- [ ] Map editor with a mouse: shape a map with every tool, check that mirroring and undo behave, save it, play-test it, and find it on the start screen

## Known testing limits

- Headless Chrome renders in software (SwiftShader), so **frame-rate numbers from these tests mean nothing**. Measure on real hardware.
- Soak outcomes are random (`Math.random` with a variable timestep). The test asserts a clean finish, not a winner ([ADR 0013](adr/0013-variable-timestep.md)).
- Pointer lock doesn't work headless. The drag-to-look fallback is what gets exercised.
