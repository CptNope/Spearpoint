# Changelog

All notable changes to Spearpoint are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.0.0-alpha.22] — 2026-12-26

The game says why when it can't start, and keeps the console quiet.

### Fixed
- **Opened straight from a folder, the game and the map editor now say what to do.** Browsers block game scripts on `file://` pages, so the buttons did nothing and only the console said why. Scripts that can't be fetched are reported at once too, instead of after 12 seconds.
- **Escape closes Settings on the start screen**, as it already did the encyclopedia.
- **No more console error on every click** when a page embeds the game without allowing pointer lock.

## [1.0.0-alpha.21] — 2026-12-25

Infantry can break into a defended base.

### Changed
- **AT teams break guard towers** (ADR 0064): rockets hit towers 2.5 times as hard as before, so two AT teams can open a defended base. A tower still beats one team on its own, and rockets do the same as before to every other building.
- **The encyclopedia shows firepower against guard towers** as its own bar.

### Planned
- v1.0: the release checklist (human-played timings, real devices).

## [1.0.0-alpha.20] — 2026-12-25

The game fits on a phone, and the bridges look built.

### Added
- **A layout for phones** (ADR 0062), upright and sideways: one thin strip along the top, Army and Build as buttons that open over the field, and the everyday orders at hand with the rest under More.
- **Timber bridges on stone piers** (ADR 0063), with boards, braced posts, rails and gate pillars, in the game and the map editor.

### Changed
- **The start screen shows touch controls on a touch screen**, and leaves out the keyboard and controller ones.
- **Hints on the command card talk about tapping** when you play by touch.
- **The itch.io version carries the minified three.js**, so there's less to download.

### Fixed
- **Phones opened a match in the mouse layout**, with panels on top of each other, until you touched the battlefield. Now the first tap anywhere sets up the touch layout.
- **Resume was below the edge of a small screen** in the pause menu; it now stays in view.
- **Held upright, the command card was squeezed off the side of the screen.**
- **Scrolling a panel with a finger pressed whatever you started on**: dragging the Build menu could start a building. Buttons now wait for the finger to lift, and ignore a drag.

## [1.0.0-alpha.19] — 2026-12-25

The ground, the capture points and the map editor catch up with the new units and buildings.

### Added
- **Textured ground** (ADR 0061): grass, gravelly dirt, cracked rock and rippled sand, following the height, slope, water and paint of the map. Pebbles and grass show through each other where two meet. **Settings → Graphics → Ground textures** turns them off on a slow device.
- **New capture points:** a paved base with a steel flagpole, a cloth flag that moves in the wind, and a line with twelve ground lamps, all in the owner's colour.
- **The game's own trees, rocks, ore, sandbags, headquarters and capture points in the map editor**, instead of plain shapes.

### Changed
- **The land beyond the map** carries on from its edge as low hills. It used to be a flat sheet that cut into the hills with a jagged line.
- **Hills are smooth** where they used to be faceted.

### Fixed
- **The line around a capture point follows the ground**, instead of floating where the ground falls away.
- **Rocks on steep slopes** no longer hang in the air on their downhill side.

## [1.0.0-alpha.18] — 2026-12-25

A new look for everything on the field, and the first release on [itch.io](https://cptnope.itch.io/spearpoint).

### Added
- **A game icon, and a title, description and picture for shared links.** The missing icon was the only error in the browser's console.
- **`tools/build_itch.py`** packs the itch.io version, with three.js inside it.
- **Detailed models for the battle tank, the headquarters and every other building except walls and gates** (ADR 0057), swapped in as they load. The models built in code stay as the fallback; `?art=0` shows them.
- **Detailed harvester, scout car, APC and artillery.** The harvester's open bed fills with a heap of ore, the scout car has a driver, and wheels turn at the right speed for their size.
- **New soldiers and weapons** (ADR 0058) from free CC0 models by Quaternius ([credits](assets/models/CREDITS.md)): an AK for riflemen, a drum-fed machine gun, a scoped sniper rifle, a rocket launcher and a P90 for engineers, in first person too. Engineers wear a yellow helmet and marksmen are a different figure.
- **Real smoke, fire and dust** (ADR 0059), lit by the sun, in place of see-through balls. Shells throw up earth, vehicles go up in a fireball and black smoke, and structures come down in concrete dust. All throw chunks that bounce and settle.
- **Fires:** wrecks burn for a few seconds, and structures below a fifth of their health are on fire.
- **Muzzle flashes and gun smoke** for every weapon. Cannon and rockets also lift dust off the ground.
- **Detailed trees, rocks, ore, sandbags, walls and gates** (ADR 0060). Woods mix two conifers and a leafy tree, and rocks come in three shapes. Scenery outside the camera's view isn't drawn any more.

### Changed
- **Soldiers far from the camera are drawn with a lighter copy**, so a big army costs less to draw than before.
- **Structures draw through the instance pools** (ADR 0056), so big bases no longer slow the game down.
- **The power plant's coil** sits on a transformer at the front left of the roof.
- **Deploy and the other start buttons stay in view** while the start screen scrolls. They used to be below the fold on most screens.
- **Map links made in the itch.io version** open the game's own site, so they keep working after an update.

### Fixed
- **Flickering stripes on the headquarters roof**, where two surfaces sat at the same height.

## [1.0.0-alpha.17] — 2026-12-10

More tools and map sizes in the map editor (ADR 0055): the last of three rounds of editor work.

### Added
- **Ramp (U):** click the bottom, then the top, for an even slope between them. It cuts through cliffs on its way.
- **Roughen (J):** bumps that build up with each stroke, the same on both sides.
- **Plateau (L):** a flat top 2–20 m above where you start. With **Cliff edges** on, its steep sides become cliffs, so it's high ground you reach by a ramp or a gap.
- **Paint (N):** road, sand, rock or meadow ground, in the editor and the game.
- **Water at up to 8 levels:** pick a level to move its water or paint more of it, or pick New level for water at another height. A lake on a plateau and a river below it can be on one map, each blocking and fording by its own depth.
- **Map sizes:** small (320 m), standard (440 m) and large (560 m) in New map, with bases, points, ore and 1v2 spots scaled to fit.

### Changed
- **The water level slider** goes from −10 to 30 m.
- **The tool list** goes to two or three columns when it wouldn't otherwise fit above the options.

### Fixed
- **A region pasted exactly on the centre** (or on the midline, mirrored) went in as copied and left the map out of symmetry. Found by the fuzzer.

## [1.0.0-alpha.16] — 2026-12-10

Precise editing in the map editor (ADR 0054): the second of three rounds of editor work.

### Added
- **Properties panel:** a selected object's exact position, a bridge's ends and width, a sandbag arc's facing, and a tree's or rock's size and turn, all editable as numbers. The twin follows.
- **Multi-select:** Shift+click adds, Shift+drag draws a selection box, Ctrl+A selects everything but trees and rocks. Drag any selected object to move them all, nudge with the arrow keys (Shift: 10 m), and Delete removes them, twins included.
- **Copy and paste:** Ctrl+C, Ctrl+X and Ctrl+V for objects. The **Copy region** tool copies a box of terrain, water, cliffs and objects to paste elsewhere. Under a symmetry, pastes go in at the twin spot too, turned or reflected to match.
- **Grid:** 4, 10 or 20 m, drawn on the ground, with placing and moving snapping to it (hold Ctrl to place freely).
- **Top view (F):** look straight down, north up.

### Fixed
- **Pasting across the centre or the midline, or into a nearly full list,** could leave a map slightly out of symmetry. Found by the fuzzer before release.

## [1.0.0-alpha.15] — 2026-12-10

A map editor that's hard to break (ADR 0053): the first of three rounds of editor work.

### Added
- **Symmetry modes:** rotate 180° (the shipped maps) or mirror north–south, or off. Objects placed almost on their own twin spot snap onto it, and a map opens in the mode it already follows.
- **Unsaved work per tab:** each editor tab keeps its own draft, a reload brings it back, and work from other tabs or earlier visits can be recovered from Open → Unsaved work.
- **Safe saving:** if another tab saved the same map since you opened it, your tab tells you, and saving asks whether to replace that version or keep both. Open shows how much browser storage your maps use.

### Fixed
- **Map names are text everywhere.** A shared map whose name was markup could run script on the start screen and in the saved-games list.
- **Edits that fail part-way are rolled back,** and the editor keeps running.
- **Moving a 1v2 base** on a map without its own 1v2 spots changed the defaults for every map.
- **Levelling under a 1v2 base** broke the map's symmetry.
- **Moving a long bridge** could push its ends off the map.
- **Damaged saved games:** one of the wrong shape no longer breaks the start screen. One damaged inside starts a fresh match on its map, with a note.

### Changed
- **Stricter map checks:** a map from a file or a link is checked completely: terrain size and range, water and cliffs, names, point names, counts, tree and rock sizes, and bridge sizes. A broken one is refused with the reason.

## [1.0.0-alpha.14] — 2026-12-09

### Added
- **Map links (ADR 0052):** the map editor's Share builds a link that carries the whole map: a play link that opens the game on it, and an editor link that opens it in the editor. Nothing is uploaded, and the shipped maps come to about 13 K characters. A copy joins your maps when you open one, and a bad link says why.
- **Load map file** on the start screen plays a map someone sent you as a file, which is how to share on Discord, where a link is too long for a message.
- **APC firing ports (#47):** up to four soldiers riding in an APC fire their rifles or machine guns from the ports, at 60% of their usual accuracy (less on the move). Nothing can shoot them while they ride. Rocket soldiers have to get out to fire.

### Changed
- **Woods block sight (#59):** sight thins out through trees. You see a lone tree's far side, and a few metres into a wood but not through it, so anyone deep inside is hidden. From 9 m or more above the canopy, on a hill or a tall structure, you see over it.

## [1.0.0-alpha.13] — 2026-12-08

### Fixed
- **AI scouting (#41):** where your base isn't at the mirror of theirs (a player's map that isn't mirrored, or 1v2), enemy commanders scout your start position first instead of guessing. On the shipped maps in 1v1 the guess was already right, so those matches play exactly as before.

### Changed
- **AI log:** each wave's end now says how many enemy structures it razed (`wave broken (… ) razed 1`), and a wave that wins says so.
- **Pacing (#64):** re-measured, and resolved by the River's point move in alpha.11: 31 of 36 AI-vs-AI matches end in 10–25 minutes.
- **Tactics test:** notes how to re-pick its seeds when the AI's opening changes.

### Not changed
- **AI raiders (#9)** still stay on captured points once every point is taken. Sending them back to the army made matches longer.

## [1.0.0-alpha.12] — 2026-12-08

A map editor (ADR 0051), built on maps that are data (ADR 0050).

### Added
- **Map editor** (`editor.html`, or Map editor on the start screen):
  - **Terrain:** raise, lower, smooth and flatten the ground; paint water (with one water level for the map) and cliffs.
  - **Objects:** place ore fields, sandbag arcs, bridges, trees and rocks; move bases, capture points and the 1v2 enemy bases.
  - **Mirroring:** on by default, so every edit is mirrored through the centre and both sides stay fair.
  - **Map check:** runs as you edit, using the game's own pathfinding rules (vehicles need gaps of about 5.5 m). An overlay shows where vehicles can't go.
  - **Undo and redo**, and unsaved work comes back if you close the page.
  - **Saving and files:** save in the browser, export and import map files, or export a game file that replaces a shipped map in the source.
  - **Play-test** opens the game on the map. Your maps are listed on the start screen, marked "yours". A map saved with check errors stays a draft until they're fixed.

### Changed
- **Maps are data (ADR 0050):** each map is now a file of terrain heights, water, cliffs, bridges, bases, points, ore, cover, trees and rocks, instead of code. The three maps were converted exactly and look and play the same.
- **Terrain code:** `terrain.js` builds the ground, water and bridges from map data, for the game and the editor alike.

## [1.0.0-alpha.11] — 2026-12-08

### Changed
- **River crossing:** points A and C no longer sit on the fords, which looked like they were in the river. Each now stands on dry bank about 18 m from the water, one on each side's bank, with a ford leading across to the other. B stays on the island. Sandbags sit on each bank of a ford, between it and its point.

## [1.0.0-alpha.10] — 2026-12-07

Units get through gaps and past each other (ADR 0049).

### Fixed
- **Gaps between trees (#8):** paths no longer treat narrow gaps between trees as closed.
  - Clearance is now measured from each trunk's real edge, not from the whole 2 m grid cells it touches.
  - Every 3–8 m gap is open to infantry, and most 5–8 m gaps to tanks.
- **Infantry crowds (#33):** soldiers now step around a unit that's stopped, slow or coming the other way, instead of pushing into it.
  - Three squads meeting head-on in the open used to lock up completely; they now pass in about 11 seconds.
  - Through a 6 m gap it takes 16 s, down from 21.5 s.
  - Vehicles steer as before.
- **Rusher's APC:** it now lets its squad out before driving into a known tower's range, instead of being destroyed with them aboard.
- **Turtle's wall:** it no longer gives up for the whole match when troops happen to stand on the gate spot; it tries again.

### Known issues
- **Match length (#64):** since alpha.8, more AI-vs-AI matches run past 25 minutes, especially on the River.

## [1.0.0-alpha.9] — 2026-12-07

Small fixes.

### Fixed
- **Scorch marks and rubble in fog (#53):** made out of your sight, they used to show dimly through the fog of war. Now they appear when your side sees the spot, already as faded as they would have been.

### Notes
- **Shared refinery docks (#7):** measured and left as they are. Four harvesters on one refinery earn 85% of four times one. A dock queue made no difference, so the loss comes from sharing ore fields and travel, not jostling at the dock.

## [1.0.0-alpha.8] — 2026-12-07

AI personalities rebalanced (#63).

### Changed
- **Barracks while saving for a tank:** enemy commanders no longer stop it at two squads. It keeps three, and trains more once it has a tank's price to spare. Tank-leaning plans (Balanced, Tech, Turtle) now field a full army.
- **Rusher:** builds its second refinery after its armory instead of third, so a rush no longer out-earns everyone as well.
- **Result:** in AI-vs-AI tests every personality now wins 42–67% against every other. Before, the Rusher won 67–83% against all of them.

## [1.0.0-alpha.7] — 2026-12-06

A tactic for each enemy personality (ADR 0048).

### Added
- **Turtle walls in:** once its barracks is upgraded, an arc of wall across the approach to its base, with a gate in the middle and the ends open.
- **Rusher rides in:** an extra APC carries one squad of each wave to its rally, then drives at the target and lets them out close to it.
- **Tech spots for its artillery:** it keeps two artillery pieces and a scout car that parks out of tower range during a siege, so the artillery shells the defenders it can see. A hurt car goes home and another takes over.

### Known issues
- **The Rusher is too strong:** it now beats every other plan in AI-vs-AI tests (67–75%), and Balanced is the weakest plan. This started with the cannon-tower change in alpha.4 and is next on the list (#63).

## [1.0.0-alpha.6] — 2026-12-06

Allied commanders in 1v2 attack together (ADR 0047).

### Changed
- **1v2:** the two enemy commanders now coordinate.
  - **One target:** a commander attacks its ally's target, from its own side.
  - **Joining early:** it sends a smaller wave early to join an attack that's still gathering.
  - **Together:** both waves go in at the same time.
- **The result:** in AI-vs-AI tests, 85–97% of enemy attacks are now joint (41% before, by chance). Difficulty is unchanged.

### Notes
- **Roadmap #60 re-described:** the long matches it described are even midgames, not a commander that stops attacking. The soak logs show both sides launching waves throughout.

## [1.0.0-alpha.5] — 2026-12-06

Controller and touch catch up with the keyboard (#38, #37).

### Added
- **Controller:**
  - Hold **LB** and press **X** to queue an order after the current one. Add **RT** to queue an attack-move.
  - Hold **RB** and press the d-pad to save the selection as group 1–4. Hold **LB** and press the d-pad to recall one; do it twice quickly to centre on it.
- **Touch:** a **Queue** toggle (while it's lit, each tapped order joins the route) and group buttons **1**–**4**. Tap a group button to recall that group, or long-press to save the selection to it.

### Changed
- **LB and RB:** tapped on their own they still step through your squads, but now on release, so they can double as modifiers.
- **The armory card on phones:** research buttons sit three to a row with a one-line summary, so all four fit without scrolling.

## [1.0.0-alpha.4] — 2026-12-06

Tower balance (#56).

### Changed
- **Cannon tower:** it now hits vehicles 2.6× as hard (was 1.1×) and has 1,450 health (was 1,300).
  - One level-1 cannon tower now beats a lone battle tank. Before, the tank won every staged duel.
  - Two tanks still beat it.
  - It is no better against infantry, so infantry waves don't grind against it.
- **Gun tower:** unchanged. It already beats a rifle squad when it has power.

## [1.0.0-alpha.3] — 2026-12-06

The tutorial (ADR 0046).

### Added
- **The tutorial:** a **Tutorial** button on the start screen starts a guided match on the Valley against a passive enemy.
- **Ten steps:** look around, select Alpha, send it to point B, build a power plant, train a second squad, take B, take control of a soldier, go back to command, clear an enemy AT team off point C, and take C.
- **Each step** advances when it's done, whichever way you did it.
- **The step card:**
  - instructions for keyboard and mouse, controller or touch, using your own bindings
  - **More about this**, which opens the step's encyclopedia entry
  - **Leave**
- **The objective:** a pulsing gold ring on the ground and the minimap.
- **The finish screen** leads to a skirmish.

### Fixed
- **Continue:** the start screen showed it even with no saved games (and it did nothing).

## [1.0.0-alpha.2] — 2026-12-06

The in-game encyclopedia (ADR 0045).

### Added
- **The encyclopedia:** every squad, vehicle, structure and research, plus nine short rules (winning, ore, capture points, power, suppression and cover, sight, upgrades and repair, building, taking control).
- **Each entry shows:**
  - what it's for, and its cost, build time, health, speed, sight, range and requirements
  - damage per second against infantry, vehicles and structures, as bars
  - for squads, the soldiers in them
  - for structures, what each upgrade level changes
  - for research, exactly what it changes
- **Always current:** every number is worked out from the game's own tables, so it can't go out of date.
- **Opening it:** from the start screen or the pause panel, or with the **?** on the command card, which opens the selected unit's or structure's entry and pauses until you close it.
- **Moving around:** arrow keys or the d-pad move through entries and tabs; Esc or B closes.

### Changed
- The damage-per-second maths moved from the doc generator into `effects.js`, shared by the game and the docs.

## [1.0.0-alpha.1] — 2026-12-06

Save and load (ADR 0044).

### Added
- **Saving:** three save slots in the pause panel (**P**). Each shows the map, mode, difficulty, game time and when it was saved.
- **Loading:** from the pause panel or the start screen's saved-games list; **Continue** on the start screen loads the most recent save.
- **Autosave:** every 3 minutes of game time, into its own slot.
- **Exact continuation:** a save is the whole match, including the AI commanders' plans, both sides' fog, shells in flight, control groups and the soldier you were driving. A loaded game carries on exactly as it would have.
- **Errors:** a save the browser refuses (storage full or disabled) says so.
- `?load=slot` and `?haltAt=N` for tests.

## [0.7.1] — 2026-12-06

The River crossing reworked (ADR 0043).

### Changed
- **The island:** the middle of the river is now an island carrying point B, reached only by two bridges, one from each bank.
- **The fords:** they're gravel bars standing clear of the water, so A and C are on dry ground.
- **New water:**
  - **Depth:** it's pale and clear in the shallows and deep teal in the channel.
  - **Surface:** foam along every shore, drifting ripples, sky reflections and sun glints.
  - **Fog:** it's darkened by the fog of war like the ground.

### Fixed
- **Capture points:** on the river map they stood in the water.
- **Fake lakes:** low ground away from the river was painted in riverbed colours, which looked like lakes on the overview.

### Added
- **Bridges:** units walk and drive on the decks, sight and shots skim them, and nothing can be built on them.
- `tests/maps_test.py`: 5 river checks (28 in all).

## [0.7.0] — 2026-12-06

1v2 (ADR 0042). This completes v0.7.

### Added
- **1v2:** pick *Two* opponents on the start screen to face two allied enemy commanders.
  - **Bases:** side by side on the far half of any map, each with its own ore.
  - **Shared:** sight, gates and capture points; they never shoot each other.
  - **Commanders:** both use your chosen difficulty and personality, and the end screen names both.
  - **Winning:** you win when both are beaten.
- **The handicap:** each enemy mines 55% in 1v2, so two bases don't double their economy. The setup panel says so.
- **Teams and sides:** teams own things and sides fight. Fog, spotted structures, gates and capture points are per side; economy and AI plans per team.
- **Colours and call signs:** a third team colour (magenta) and call-sign set.
- `tests/versus_test.py`: 13 checks.

### Changed
- **Refinery placement:** each starting base puts its refinery on the side facing its nearest ore. 1v1 layouts are unchanged.


## [0.7.0-alpha.4] — 2026-12-06

Terrain blocks sight (ADR 0041).

### Added
- **Sight over terrain:** hills, the mountain ridge and river banks block sight. Fog now matches what you can shoot.
  - **Eye heights:** soldiers see from head height, vehicles a little higher, and structures from their roof, so a tower sees over a low crest.
  - **The river:** you see across it to the far bank.
- `tests/sight_test.py`: 11 checks.

### Changed
- **Mountain pass:** the passes are wider (about 20 m in the middle, 36 m on the flanks). With sight blocked, waves trickled through the narrow ones and lost piecemeal.

### Known issues
- **Trees:** they still don't block sight (#59).
- **Siege grinds:** about 1 AI-vs-AI match in 12 on the valley and the pass becomes a siege grind past 30 minutes (#60).


## [0.7.0-alpha.3] — 2026-12-06

Controller remapping (ADR 0040).

### Added
- **Controller remapping:** a Controller section in Settings for all 25 controller actions, grouped by command view, field and everywhere.
  - **Binding:** pick a row (click it, or press A on it), then press the new button. A button another action uses in the same view swaps the two.
  - **Can't lock yourself out:** Start always pauses and cancels a pending binding, and the d-pad, A and B always work the settings panel.
- **Southpaw:** an option that swaps the controller sticks, so you move with the right and look with the left. The stick clicks swap too, so sprint stays on the stick you move with.
- **PlayStation names:** ✕ ○ □ △, L1 and R2 on PlayStation controllers, in Settings and the help line.
- `tests/pad_remap_test.py`: 13 checks.

### Changed
- **The help line** builds its controller hints from your current buttons and stick layout.
- **The settings panel** can be worked with a controller from the start screen too.
- **Roadmap tidy-up:** shipped known issues are closed, and plans that pointed at past milestones are retargeted.


## [0.7.0-alpha.2] — 2026-12-06

Two new maps (ADR 0039).

### Added
- **River crossing:** a river winds across the middle. It's crossed only at three shallow fords, with a capture point on each.
- **Mountain pass:** a rugged, snow-capped ridge splits the map. It's crossed at a narrow central pass and two wider flank passes, with a capture point in each.
- **Map choice:** on the skirmish setup panel. Picking a different map reloads the page onto it. `?map=` picks one for one match.
- **Impassable ground:** deep water and cliffs. Paths go around them, structures can't be placed on them, and a unit you drive stops at the edge.
- `tests/maps_test.py`: 23 checks.

### Changed
- **The end screen** names the map.


## [0.7.0-alpha.1] — 2026-12-06

Skirmish setup, AI personalities and difficulty (ADR 0038).

### Added
- **Skirmish panel** on the start screen: difficulty, enemy commander and starting credits. Each choice is explained, and the choice is kept for next time.
- **Four enemy commanders,** or Random (revealed on the end screen):
  - **Balanced:** the standard plan.
  - **Turtle:** upgraded towers and armour, then late, large waves.
  - **Rusher:** early, frequent infantry waves.
  - **Tech:** early research, then armour.
- **Four difficulties:**
  - **Easy:** slower to act and attack, fires 35% slower, 75% income.
  - **Normal:** as before.
  - **Hard:** quicker, full fire rate, 120% income.
  - **Brutal:** acts every second, attacks early, 145% income.
- **Starting credits:** 2,000, 5,000 or 10,000.
- **URL options** for one match: `?diff=`, `?ai=` and `?credits=`, and per side (`?ai0=`, `?ai1=`, `?diff0=`, `?diff1=`) for AI-vs-AI.
- `tests/skirmish_test.py`: 14 checks.

### Changed
- **The end screen** names the enemy you fought.

### Known issues
- **Towers are poor value** (#56): AI plans that spent most on towers lost every game. Game balance is unchanged; the personalities were tuned around it.


## [0.6.1] — 2026-12-05

### Fixed
- **Harvesters bringing home partial loads (#55):**
  - **What happened:** a harvester that reached the ore still rolling slowed below the mining speed during the tick, read as "not mining" and drove home with about 50 ore instead of 300. Since the fixed 30 Hz tick this happened on most trips, income fell by almost half, and AI-vs-AI matches dragged (16 of 24 on target, median 21.6, some over 50 minutes).
  - **Now:** a harvester in ore with room waits until it has stopped.
  - **Result:** 24 of 24 soak matches on target, median 15.3 minutes, blue 11 and red 13.
- **ADR 0037:** it now records the real cause; fire rates weren't it, and stay at their listed values.

### Added
- `tests/economy_test.py`: 5 checks on full harvester loads and income.

## [0.6.0] — 2026-12-05

The fixed timestep and a seeded simulation (ADR 0037). This completes v0.6.

### Added
- **Fixed 30 Hz tick:** the simulation always advances exactly 1/30 s, whatever the frame rate. Frames between ticks are drawn interpolated, so motion stays smooth on fast screens. A slow machine plays in slow motion instead of skipping ahead.
- **Seeded matches:** every random choice that can change a match comes from one seeded generator (`src/rng.js`). `?seed=N` plays the same AI-vs-AI match again, tick for tick, whether it's drawn or run headless.
- **Debugging:** `G.tick` and `G.haltAt` for stopping a match on an exact tick.
- `tests/determinism_test.py`: 11 checks.

### Changed
- **Fire rates hold exactly:** a weapon keeps the part of a tick it came off cooldown in. Machine guns and towers now fire at their listed rate instead of rounding up to whole frames (up to a third faster in soak runs).
- **Fast soak runs:** they step the same 1/30 s tick as the game (was 50 ms), so they take about 1.5× longer.
- **Death poses:** they turn the body's drawn copy, not the unit's heading.

### Known issues
- **Sieges are slower:** 16 of 24 soak matches ended in 10–25 minutes (median 21.6; was 11 of 12, median 17.9), with 8 running long. A balance pass is next (#55).
- **One browser only:** determinism holds within one browser engine; across engines the same seed may drift (#54).

## [0.6.0-alpha.4] — 2026-12-05

Keyboard rebinding and battle feedback (ADR 0036).

### Added
- **Keyboard rebinding:** a Keyboard section in Settings for all 18 actions. Click one and press a key; Escape cancels.
  - **Physical keys:** bindings follow the key's position, so they work on any layout.
  - **Clashes:** a key another action uses in the same view swaps the two, and the panel says so. Field-only and command-only actions can share a key.
  - **Fixed keys:** Escape, Enter, F5, F11, F12 and 1–9 can't be bound. The arrow keys always move.
  - **Everywhere:** the help line shows your keys. Bindings are kept with the other settings and reset with Restore defaults.
- **Scorch marks:** shells, artillery, wrecks and falling buildings blacken the ground where they burst. Marks fade after about a minute. All of them together are one draw call.
- **Rubble:** a destroyed structure, wall or gate leaves a pile of broken concrete for two and a half minutes. It's cosmetic: you can build and drive over it.
- **Deaths:**
  - **Soldiers:** they fall away from whatever killed them, onto their back or front. A blast throws them clear, and they land in a puff of dust.
  - **Tanks:** a tank killed by a blast often loses its turret, which goes up and lands askew on the hull. Other wrecks jolt and settle at a slight tilt.
- `tests/feedback_test.py`: 20 checks for rebinding, scorch marks, rubble and death poses.

### Fixed
- **Roadmap:** the draw-call target showed a pre-instancing estimate (about 1,700); it's now the measured 47.

## [0.6.0-alpha.3] — 2026-12-05

The soundscape (ADR 0035).

### Added
- **Engines:** the four nearest vehicles, and always the one you drive, have an engine that rises in pitch with speed. Tanks and artillery rumble low; scout cars are higher. In the command view you hear what the camera is looking at.
- **Ambience:**
  - **Wind:** stronger high above the field, with gusts.
  - **Distant battle:** a rumble that swells with shooting anywhere on the map and fades in about ten seconds when it stops.
- **Voice announcements:** "Unit ready", "Construction complete", "Base under attack", "Unit lost", "Structure lost", "Enemy structure destroyed", "Structure captured", "Low power", "Power restored". They use the browser's speech, each throttled.
- **Settings:** an engines and ambience slider, and a voice announcements toggle.
- `tests/audio_test.py`: 11 checks, reading the live audio graph and recording speech through a fake speech engine.

### Fixed
- **Artillery test race:** a shell already in the air could hide the new one. The test now identifies the new shell directly.

## [0.6.0-alpha.2] — 2026-12-05

Instanced units (ADR 0034).

### Changed
- **Instanced drawing:** soldiers and vehicles now draw through one instanced mesh per part, instead of seven or eight meshes per soldier. About 190 units on the field went from **1,227 draw calls to 47**, and a quiet start from 82 to 47. The test renderer's frame time fell from 6 ms to 2 ms. Animation is unchanged: each unit keeps its hips, legs, rig, turret and wheels as invisible transforms.
- **Shared geometry:** soldier and vehicle antennas and the engineer's tool pack share one geometry instead of building their own per unit.
- **Wrecks:** destroyed vehicles share one darkened material per source material, where each wreck used to clone its own.

### Added
- `tests/perf_test.py`: 6 checks. It covers draw calls at the cap, one soldier drawn per visible soldier, nothing drawn out of sight or inside an APC, and wrecks.

## [0.6.0-alpha] — 2026-12-05

Settings and alerts (ADR 0033).

### Added
- **Settings:**
  - **What you can change:** mouse, controller and touch look sensitivity, invert vertical look, shadows (high, low, off), render scale and volume.
  - **Where:** Settings on the start screen, or pause (P, the touch Pause button or Start).
  - **Keeping them:** changes apply at once and are kept in the browser.
  - **Controller:** the d-pad moves through the panel and A presses its buttons.
- **Alerts:**
  - **Events:** structures under attack, complete, destroyed or captured; squads lost; units ready; and, new, your squads and vehicles under fire (at most once per squad every 25 s).
  - **On the minimap:** each one pings it, and bad ones beep.
  - **Jumping there:** Space jumps the camera to the newest alert, and pressing again steps through older ones. Controller: left-stick click. Touch: tap the alert. Alert toasts stay 5 s and say how to jump there.
- `tests/settings_alerts_test.py`: 19 checks.

### Changed
- **Space** centres on your selection only when there's been no alert in the last minute.

## [0.5.0] — 2026-12-05

Grid fog of war and artillery (ADR 0032). This completes v0.5 Combined arms: power grid, engineers, walls and gates, APC, artillery.

### Added
- **Grid fog of war** (replaces ADR 0014):
  - **The grid:** each side sees on a 4 m grid redrawn every 0.3 s.
  - **On screen:** ground you've never seen is nearly black, and ground out of sight is dimmed. Trees, rocks and ore darken with it, and the minimap has the same shroud. The fog is lighter in first and third person.
  - **Enemy structures:** they appear only once found and stay, as last seen.
  - **Sight:** scout cars see 95 m, infantry and other vehicles 60 m, artillery 40 m, structures 45 m and towers 65 m past their edge.
- **Artillery** (vehicle factory level 2, 1,100 credits):
  - **Weapon:** a howitzer with 35–150 m range, one shell every 6.5 s, and 7 m splash that reaches structures.
  - **Targets:** it fires at enemy units your side can see, or structures your side has spotted, with no line of sight, and only when stopped. Shells arc and scatter with distance.
  - **Driving it yourself:** looking up and down sets the range, and a ring marks where the shell will land.
- **AI artillery:** one piece once it has two tanks, a second from its third wave.
- `tests/fog_artillery_test.py`: 15 checks for fog and artillery.

### Changed
- **Orders test:** it now polls for the upgrade button instead of waiting a fixed time; it had failed intermittently.

### Fixed
- **The fog leak:** enemy structures were visible in 3D before you found them (known issue #4).

### Balance
- **Howitzer:** first tuned at ×1 against infantry with up to two per AI. That made AI-vs-AI games drag (6 of 48 over 25 min), because artillery at home shelled every incoming wave; a control batch with AI artillery off had none over 25. It now does ×0.55 against infantry and ×0.6 against vehicles (structures unchanged), and the AI keeps one.

### Measured
- **After the tuning:** 24 matches, 22 in 10–25 min, median 18.5.
- **Win balance:** blue has won 37 of 96 matches since the fog change. The fog grid is mirror-symmetric, so this is recorded to watch.

## [0.5.0-alpha.3] — 2026-12-05

The APC (ADR 0031).

### Added
- **APC** (vehicle factory, 650 credits, no upgrade needed): 1,000 health, 8 m/s, a machine gun, carries one infantry squad.
  - **Board:** select a squad and right-click the APC. Or, leading a squad yourself, press F beside an empty APC: your squad boards and you drive.
  - **Ride:** passengers can't shoot or be shot, still count toward your army size, and orders you give them drive the APC. The army list shows "Riding in APC 1" and "carrying Alpha".
  - **Unload:** the Unload button on the APC's or the squad's card, or F while you drive. The squad steps out behind the APC.
  - **Destroyed:** passengers bail out hurt, each losing about 40% of their health.
- **F as the interact key** now boards and unloads as well as capturing; the HUD and touch button say which. Controller A does the same.
- **AI:** one APC as its engineers' taxi. They ride to sieges and get out right beside a weakened objective. It never joins an assault wave.
- **Combined arms test:** 9 more checks (41 in all): the factory button, boarding by right-click, population, the army list, orders driving the APC, Unload from the card, bailing out, F to board and unload.

### Changed
- **Combined arms test:** it now polls for HUD and game-loop conditions instead of waiting fixed times, which made it stable across repeated runs.
- **Scout car and APC machine gun:** they share one model, now built per team. Before, both teams used the colour of whichever team built one first.

### Measured
- **48 AI-vs-AI matches:** 45 in 10–25 min (medians 15.7 and 16.9). Blue won 23 of 48. The AIs made 21 APC drops and 16 captures.

## [0.5.0-alpha.2] — 2026-12-05

Walls and gates, and engineers the AI and your own soldier can capture with (ADR 0030).

### Added
- **Walls:** 2 m segments at 20 credits each, laid by clicking the start and then the end, or by dragging. The ghost shows every segment, red where one can't go, and the card counts segments and cost. Shift carries on from the end. Towers fire over walls; shots fired by hand hit them.
- **Gates:** 200 credits, about 7 m wide. Drop one on your wall and it replaces the segments under it (refunded). Your units walk and drive through, with doors that slide open; the enemy can't, on the nav grid or physically.
- **Sealed-in warning:** a wall that cuts your barracks, factory or refinery docks off from your HQ is allowed, with a warning to add a gate.
- **AI breaching:** if its tanks can't reach a siege target, the wave breaks the wall or gate segment most directly on its way, widening the gap until tanks fit.
- **AI capture:** when a siege targets your barracks or factory, the AI's engineers follow the wave and go in once it's below 75%, and the wave holds its fire on the objective while they close in.
- **Interact key:** an engineer you control captures the enemy structure it stands beside with F (controller A, touch Capture). The HUD says when you're close enough.
- Combined arms test: 11 more checks (32 in all): F capture and hand-off, walls by clicks and by drag, gate snapping and passability, the sealed-in check.

### Changed
- **Navigation:** each team has its own clearance map, so gates can be open to one side only. Benchmark unchanged: 100% arrival, 0 failed searches.
- **"Would block a route":** now fails only for a spot that newly cuts something off, so a walled base can still build.

### Fixed
- **Captured objectives:** after the AI captured a siege's objective, the wave kept targeting it and the siege stalled for a minute. A captured objective now counts as taken.

### Measured
- 24 AI-vs-AI matches: 23 in 10–25 min, median 16.4; blue 13, red 11. The AI captured 10 structures in 6 matches.

## [0.5.0-alpha] — 2026-12-05

The first half of v0.5 Combined arms: a power grid and engineers (ADR 0029).

### Added
- **Power grid:**
  - **Power plant:** 500 credits, supplies 60 power (80 and 100 with upgrades). The HQ supplies 50.
  - **Draw:** every other structure uses power once finished: refinery 20, barracks 15, factory 25, armory 20, gun tower 10, cannon tower 20.
  - **Short power:** when a side uses more than it supplies, its construction, training, vehicle building, upgrades, research and tower fire all run at half speed.
  - **Damaged plants:** a plant below half health gives half its supply.
  - **HUD:** a power meter under your credits, red when you're short, with toasts when you go short and when power is restored. Build-menu buttons show +supply or −draw, in red when building would leave you short, and the placement card says how much you'd have spare.
  - **AI:** it builds a plant before any structure that would leave it short, behind its HQ when there's room.
- **Engineer team** (barracks, 500 credits, two engineers with a yellow tool pack):
  - **Capture:** right-click an enemy structure below 50% health and one engineer goes inside: the structure is yours. Above 50% they wait beside it. The HQ can't be captured.
  - **Repair:** right-click your damaged structure or vehicle for free repair: 15 health per second per engineer on structures, 8 on vehicles.
  - **On their own:** with no orders, engineers repair anything damaged within 18 m.
  - **AI:** it keeps one team at home for repairs; it doesn't capture yet.
- `tests/combined_arms_test.py`: 21 checks for power and engineers, with real right-clicks.

### Fixed
- Generated AI table: the rally-point row still said the AI doesn't scout.

### Measured
- 48 AI-vs-AI matches: 45 in 10–25 min, median 16.9; blue 27, red 21. Two ended under 10 minutes (known issue #44).

## [0.4.0] — 2026-12-05

v0.4 Tactics is complete. This release adds AI scouting and flanking, structure repair, and two fixes.

### Added
- **AI scouting** (ADR 0028):
  - The AI only targets and plans around structures it has spotted.
  - Until it finds your HQ, barracks or factory it sends a scout: its first rifle squad, then a scout car.
- **AI flanking:** 40% of waves with 4 or more squads split into two prongs that come in from different sides and meet at the objective.
- **Structure repair:** a Repair toggle on damaged structures: 2% of health per second at 0.25 credits per health point. It stops when full, pauses without credits, and states the exact rate and full-repair cost. A green + marks structures under repair.
- **AI repair:** the AI repairs damaged structures between waves, never with enemies nearby.
- Orders test: 7 more checks (23 in all): unlock buttons and repair.

### Fixed
- **Unlock buttons:** the battle tank and AT team buttons always looked locked ("Needs vehicle factory level 2"), even after the upgrade, though clicking them worked. The command card passed the requirement where the team belonged. The card and the build queue now share one check, `canEnqueue()`, which also covers the population cap and a full queue.
- **Defensive squads:** a squad whose chase ended at the enemy's last position now walks back to its post.

### Measured
- 96 AI-vs-AI matches: 92 in 10–25 min, median 16.3; blue 55, red 41 (within chance).

## [0.4.0-alpha.3] — 2026-12-04

Exact upgrade text, queued orders, control groups and stances.

### Added
- **Exact upgrade and research text:** every button lists what changes, before → after, for example "Health 900 → 1,350 · Damage per round 12 → 16.8 · Range 50 m → 56 m", plus any unlock and the 25% repair.
  - The text is worked out from config.js by a new `src/effects.js`, and the docs' upgrade and research tables use the same code.
  - Research multipliers now live in config (`RESEARCH.x.mult`), so the text and the effect can't disagree (ADR 0027).
- **Queued orders:** Shift + right-click adds an order after the current ones. Selected squads show the chain on the map, numbered, and the army list shows how many are queued.
- **Control groups:** Alt + 1–9 (or Ctrl + 1–9 where the browser allows) saves the selection; 1–9 recalls it, and a double tap centres on it. Groups keep their surviving squads, and the army list shows their numbers.
- **Stances** for your squads, from the command card:
  - **Defensive** (default): fights near its post, chases, and returns.
  - **Aggressive:** chases anything within 45 m.
  - **Hold fire:** shoots only on an attack order.
- `tests/orders_test.py`: 16 checks with real input for queues, groups, number keys, stances and the upgrade text.

### Fixed
- The number keys picked squads in creation order while the army list numbered them by type, so "2" in the list could select a different squad. Both now use the list order.

### Changed
- In full screen the game asks for keyboard lock, so Ctrl + number reaches it in Chrome.

## [0.4.0-alpha.2] — 2026-12-04

Pathfinding rebuilt, suppression and cover, and a fair map.

### Fixed
- **A\* pathfinding never worked.** The priority queue's arguments were swapped (since v0.2), so every path search failed and units walked straight at their goal into buildings and trees. Rebuilt; see Changed.
- A harvester could loop a few metres short of its dock when a building stood beside it, freezing that side's income. Paths now end with a final approach to targets that are open but tight, and unloading times out.
- **The map wasn't mirrored, despite the docs:** red's base sat 10 m higher, and red won 68% of AI-vs-AI matches. Terrain, trees, rocks and sandbags are now point-symmetric (ADR 0026).
- A unit that got stuck dropped its order. It now pauses and replans.

### Changed
- **Navigation** (ADR 0024):
  - 2 m grid where obstacles mark every cell they overlap, with a clearance map.
  - Paths sized to each unit, so tanks only take gaps they fit.
  - Unreachable targets become the nearest reachable point.
  - Typed-array A\* that keeps off walls; stuck vehicles reverse and turn before replanning.
- **Placement:**
  - Structures need a 6 m gap and can't go on trees, rocks or sandbags.
  - No spot may cut a building exit, refinery dock or nearby ore field off from your HQ.
- **AI opening:**
  - The first wave goes at 5:00 (was 3:20), and the cannon tower comes right after the factory upgrade.
  - Dominance launches wait until 10:00.
  - The barracks keeps 2 squads while saving for a tank.
- Red's 10% fire-rate handicap now applies only against a human, not in AI-vs-AI matches.

### Added
- **Suppression** (ADR 0025): rounds and blasts landing near enemy infantry suppress them. Pinned soldiers (at 50%) fire at half rate, move at 60% speed and dive for cover, shown by amber chevrons and "Pinned down". Your own soldier gets darkened screen edges instead.
- **Cover:** within 2 m of a rock or sandbag that lies toward the shooter, AI hit chance drops 35%. Sandbag arcs sit at every capture point and in the field.
- `tests/nav_bench.py`: sends rifle squads, tanks and scout cars across a built-up mid-game map and reports arrivals, give-ups and search cost. `G.nav` counters back it.
- New screenshot `cover.jpg`; all images regenerated for the new map.

### Measured
- **Navigation benchmark:**
  - Before: rifle squads 100% arrived, tanks 75%, scout cars 72%, with 64% of searches failing.
  - After: 100% for all three over 6 matches, no failed searches, about 0.05 ms per search.
- **Pacing:** 36 of 36 AI-vs-AI matches in 10–25 min (median 14.3), wins 17–19.

## [0.4.0-alpha] — 2026-12-04

The first v0.4 Tactics item: the AI attacks in sieges, and match pacing is fixed.

### Added
- **AI sieges** (ADR 0022):
  - Waves pick the enemy HQ, barracks or factory with the weakest tower cover, gather at a rally point outside tower range, and assault together: the guard towers first, then the objective.
  - Tanks and AT teams lead; rifle squads follow a few seconds later.
  - Squads under 30% strength fall back, and broken squads regroup into full ones at home.
  - Waves pull back when worn below 35% of their starting power, or after 60 s without progress.
  - A dominant AI attacks sooner and stops building extra towers.
- **Vehicle repair:** vehicles within 25 m of their own factory repair 2.5% of health per second, free. This is the vehicle half of the roadmap's repair item.
- **Fast soak mode:** `?fast=1` draws nothing and steps a fixed 50 ms. `tests/ai_vs_ai.py` now runs 3 fast matches by default and reports pacing, with `--strict`, `--render` and `--log` options (ADR 0023).
- `G.aiDebug` and `G.aiLog`: siege phase and event log for diagnosing AI matches.

### Changed
- **Attack-move** stops for enemy units, and for structures only with rockets or cannons. Rifle squads shoot buildings in passing and keep moving, instead of stopping at the first one.
- AI-vs-AI pacing:
  - Before: 7 of 12 matches finished in 10–25 minutes, with a range of 7:46 to 37:53.
  - After: 34 of 36, with a median of 16.6 minutes.
  - Wins split evenly between the two identical AIs.

### Fixed
- A unit with an attack order whose path failed four times stood still until its target died. It now replans after 3 s.
- Broken AI squads no longer clog the population cap.

## [0.3.1] — 2026-12-04

Polish and refreshed images.

### Fixed
- Aiming down sights now lines the rifle's and LMG's front post up with the crosshair (it sat about 65 px low), and the rocket launcher sits bottom-right instead of covering the centre.
- Tracers passing close to the camera stay thin streaks (width capped at about 0.25° of view) instead of drawing as wide white slabs.
- The touch command card no longer clips its hint on short phone screens, and the touch hint is shorter.

### Added
- Screenshot tooling: `G.frozen` stops the world without the pause label, `G.photo` places a free camera, and `window.__spearpointDebug` gains `step()` and scene-staging helpers. `tests/screenshots.py` stages most shots in a frozen match, so every run frames the same picture, and can run in parts.
- New images: a hero shot, soldier and vehicle lineups, a firefight and a 3-second gameplay GIF. Every other image was regenerated; `battle.jpg` was replaced by `firefight.jpg`.

### Changed
- README leads with the hero image and the GIF, with a larger gallery. GAME_DESIGN, BALANCE, TESTING, ARCHITECTURE and ROADMAP updated to match.

## [0.3.0] — 2026-12-04

Look, feel and input: new models, better shooting, controller and touch.

### Added
- **Soldier models**: knees, arms holding the weapon, a modelled weapon per role (rifle, LMG with box magazine and bipod, scoped marksman rifle, shoulder rocket launcher), helmet with goggles, vest with pouches, pack. Built from merged vertex-coloured parts: 6 visible draw calls per soldier (was 7) with far more detail (ADR 0020).
- **Soldier animation**: knee-bending walk, weapons carried at low ready and raised when engaging, aim tracking up and down, recoil, flinch when hit.
- **Vehicle models refreshed**: tank (road wheels, skirts, cupola, stowage, smoke launchers, fume extractor), scout car (windscreen, roll cage, driver), harvester (cab glazing, lights, exhaust).
- **First-person weapons**: the soldier's own rig as the viewmodel, with aim down sights per role, sway, bob, a reload dip and recoil kick, plus a scope overlay for the marksman (ADR 0021).
- **Shooting feel**: instanced glowing tracers, muzzle flashes that light the scene, impact sparks and dirt kicks, camera recoil with partial recovery, layered synthesised gunfire (crack, thump, echo) per weapon, hit and kill ticks, reload and empty-click sounds.
- **Semi-automatic weapons**: the marksman rifle, rocket and tank cannon fire once per press.
- **Controller support**: a command-view cursor that also presses HUD buttons (build menu, command card, army list, minimap), box select by holding A, X to order, RT+X to attack-move, Y to take control; twin-stick field controls with light aim assist (ADR 0019).
- **Touch support**: tap to select or order, drag to pan, pinch to zoom, twist to rotate, double-tap to take control, long-press to attack-move, an action bar, Place/Cancel for building, a virtual stick with look-drag and field buttons, folding panels on small screens, and a Full screen button.
- The HUD switches its hints and on-screen controls to the last device used.
- `tests/input_test.py`: 29 touch and controller checks with emulated touches and a fake gamepad.
- ADRs 0019 (input abstraction), 0020 (merged vertex-colour models) and 0021 (weapon feel); CONTROLS.md controller and touch sections; new screenshots.

### Changed
- Player hitboxes match the new model: head, chest, hips and legs (the chest sphere shrank from 0.5 to 0.33 m).
- A double-tap or double-click anywhere on the same squad takes control (fingers needn't hit the same soldier).
- Roadmap renumbered: v0.3 is this release, and Tactics (with the AI siege work) is now v0.4.
- `?speed` is adjustable at runtime (`window.__spearpoint.speed`) for tests.

### Fixed
- `setPointerCapture` could throw on a lifted finger and drop the tap.

## [0.2.2] — 2026-12-04

The v0.2.x hardening milestone: a balance pass, AI research, a sustainable economy and small fixes. Every item was checked against its roadmap acceptance criterion; match pacing **was not met** and moves to v0.3.

### Balance
- **AT team vs tank:** rocket interval 3.4 → 5 s, rocket vs buildings 1.3 → 0.6, AT team cost 450 → 550, tank cannon damage 165 → 230. Tank building DPS per credit now beats the AT team's (64 vs 60 per 1,000 credits), and an AT team needs 2m 01s for an HQ (was 40 s).
- **Scout car:** MG damage 9 → 14, vs vehicles 0.25 → 0.45, vs infantry 1 → 0.7. Kills a harvester in 51 s (was 2m 24s).
- **Economy:** ore fields 10,000 → 14,000, regrowth 2 → 5/s per field. Soak logs showed the map being mined out around minute 12–15.

### AI
- Research is now part of the build order (`res:` steps). Both AIs finish all four research items by about 12:00 (before: none).
- Fixed a deadlock where the barracks waited for tanks while the factory waited for build-order savings. The first two tanks now ignore the savings; tanks arrive by about 6:00 instead of about 12:00.
- The infantry squad cap grows by at most 3 waves (`infantryCapGrowth`). Tank priority is set by `tanksPerInfantry`.

### Fixed
- Turning in place while controlling a soldier now swings the squad's formation behind you (it used to block your first-person view).
- First-person arm model reduced (weapon and arm now take 1.8% of the screen).
- Selling a structure needs a second click within 3 s.
- Generated tables keep acronyms ("AT soldier" no longer became "at soldier").

### Testing
- The smoke test grew from 12 to 15 checks (formation swing, two-click sell).
- The soak test now fails only on errors or no finish within 60 minutes. Match length is reported as a pacing metric. Four 0.2.2 soak runs are logged in `docs/BALANCE.md`: 36:15, 37:33, 41:06, and no finish by 45:21 (the last run's wave changes were reverted).

## [0.2.1] — 2026-12-03

Documentation and tooling overhaul.

### Added
- `tools/gen-docs.mjs`: generates every stat table in the docs from `src/config.js`, with `--check` for CI (ADR 0018).
- `docs/BALANCE.md`: generated DPS, time-to-kill and harvester income tables, known balance problems with options, and the balance log.
- `docs/CONTROLS.md`, `docs/TESTING.md`, `docs/README.md` (docs index and glossary), `CONTRIBUTING.md`.
- 8 new ADRs (0011–0018): procedural art, DOM HUD, variable timestep, fog of war, synthesised audio, asymmetric combat, testing strategy, generated stat tables. Plus an ADR template, Area and Related fields on every ADR, and a relationship diagram and lifecycle in the ADR index.
- Roadmap rebuilt: now/next/later, a v0.2.x hardening milestone, acceptance criteria and sizes, a dependency graph, 16 known issues, risks and performance targets.
- `tests/`: Playwright harness (serves from disk, no server needed), `smoke.py` (12 checks), `ai_vs_ai.py` soak test, `screenshots.py`.
- `.github/workflows/docs.yml`: CI checks module syntax and that the generated tables are current.
- Screenshots in `docs/img/`, used in the README and design docs.

### Changed
- `GAME_DESIGN.md`: match phases, map coordinates, placement rules, open design questions, and generated tables.
- `ARCHITECTURE.md`: a "where to change what" cookbook, the rendering budget, and the tooling and test flow.
- The upgrade cost formula moved into `config.js` (`upgradeCostFor`) so the game and the docs share it.

### Fixed
- The red damage tint stayed on screen after returning to command view.

## [0.2.0] — 2026-12-03

Spearpoint becomes a base-building RTS.

### Added
- **Economy:** harvesters, six mirrored ore fields that deplete and slowly regrow, refinery docks, and income from capture points (+2 credits/s each). Refineries can be built beside any ore field to expand.
- **Base building:** headquarters, refinery, barracks, vehicle factory, armory, gun tower and cannon tower. Placement uses a ghost preview that checks build radius, slope, overlaps, ore and capture points. Structures are built over time with scaffolding.
- **Upgrades:** every structure has three levels (health, production speed, ore value, tower damage and range, HQ build radius). Barracks level 2 unlocks AT teams, and factory level 2 unlocks battle tanks.
- **Research** at the armory: infantry weapons, body armour, vehicle plating, ore processing.
- **Production:** queues of up to 5 items with progress bars, cancel-to-refund, rally points, population cap of 100, and selling for a partial refund.
- **Vehicles:** harvester, scout car (MG turret) and battle tank (cannon with splash), plus the AT team (rockets). Visible rocket and shell projectiles, explosions and smoke, and damaged vehicles and buildings smoke.
- **Taking control of vehicles:** drive with W/S and A/D while the mouse aims the turret, in third person or the gunner's view. Harvesters can be driven by hand to mine and unload.
- **Navigation:** A* on a 4 m grid with string pulling, repathing when stuck, and structures that block paths dynamically.
- **Enemy commander AI:** build order with upgrades, harvester upkeep, saving up for key structures, research, raids on capture points, base defence, and attack waves that grow over time.
- **HUD:** credits and income per minute, army list grouped by type, build menu, command card for structures and squads, production and construction bars, enemy-structure fog of war (known once spotted), ore on the minimap.
- **Test options:** `?speed=N` and `?auto=1` (AI vs AI).
- **Docs:** game design with full stat tables, architecture with Mermaid diagrams, roadmap, and 10 ADRs.

### Changed
- **Victory:** destroy the enemy HQ, barracks and factory. Tickets are gone.
- **Code:** split into native ES modules under `src/` with no build step (ADR 0003). Three.js upgraded from r128 to 0.160, loaded through an import map.
- **Map:** larger (440 m) with wider flattened bases.

## [0.1.0] — 2026-12-03

First playable prototype.

### Added
- One-file Three.js (r128) game that runs straight from `index.html` on GitHub Pages.
- **Command view:** an RTS camera (pan, rotate, zoom that tilts toward top-down), click and box selection, move and attack orders on right-click, order lines, health bars and squad callsigns, plus a minimap with fog of war, click-to-look and right-click orders.
- **Possession:** take control of any friendly soldier from the map, the squad panel or the number keys, with a smooth camera fly-to between views.
- **Third and first person:** shoulder camera and first-person view with a weapon model, pointer-lock mouse look (or drag to look if the lock is refused), sprint, steady aim with zoom (the Marksman gets a scope-level zoom), recoil, reload and headshots.
- **Squads:** six soldiers in a wedge formation that follows whoever leads. A dead leader is replaced automatically. From the field, T sends the squad to the crosshair, G toggles follow or hold, and Q/E hop between squadmates.
- **Roles:** Rifleman, Gunner and Marksman, each with its own damage, rate of fire, range, accuracy, magazine and reload.
- **AI:** target selection with line of sight (trees, rocks, hills), accuracy that falls with distance and movement, and enemy squads that spread across capture points and then hunt your squads.
- **Mode:** capture points A, B and C, ticket bleed, a ticket cost per soldier lost, reinforcements every 30 s, and victory and defeat screens.
- **World:** a procedural golden-hour heightfield with flattened bases and objectives, instanced trees and rocks with collision, bunkers, flags and a sky dome.
- Simple synthesised gunfire audio that fades with distance (M to mute) and pause on P.
- `PROMPT.md` design brief and roadmap.
