# Architecture decision records

Why Spearpoint is built the way it is. Read the relevant ADRs before changing a system, and write a new one (copy [the template](0000-template.md)) when you make a choice that's expensive to reverse.

| # | Decision | Area | Status |
|---|---|---|---|
| [0001](0001-record-architecture-decisions.md) | Record architecture decisions | Process | Accepted |
| [0002](0002-three-js-static-site.md) | Three.js on a static site, loaded from a CDN | Rendering | Accepted |
| [0003](0003-es-modules-without-bundler.md) | Native ES modules without a bundler | Code structure | Accepted |
| [0004](0004-squads-as-universal-control-group.md) | Every unit belongs to a squad, and a vehicle is a squad of one | Gameplay | Accepted |
| [0005](0005-harvester-economy.md) | Harvester-and-refinery economy, with refineries allowed at any ore field | Gameplay | Accepted |
| [0006](0006-grid-astar-navigation.md) | A* on a 4 m grid with string pulling | Simulation | Accepted, amended by ADR 0024 |
| [0007](0007-capture-points-as-income.md) | Capture points become income, and victory means destroying the enemy base | Gameplay | Accepted |
| [0008](0008-possession-model.md) | Possessed units become the acting leader; vehicles hand over their turret | Gameplay | Accepted |
| [0009](0009-data-driven-tuning.md) | All tuning numbers live in config.js | Code structure | Accepted, amended by ADR 0018 |
| [0010](0010-ai-commander.md) | A scripted build-order AI, with AI-vs-AI used as the test harness | AI | Accepted, amended by ADR 0022 |
| [0011](0011-procedural-low-poly-art.md) | Procedural low-poly art, no asset pipeline | Rendering | Accepted, amended by ADR 0020 |
| [0012](0012-dom-hud.md) | HUD in the DOM, re-rendered at 5 Hz, with pointerdown delegation | UI | Accepted |
| [0013](0013-variable-timestep.md) | Variable timestep capped at 50 ms, with a speed multiplier | Simulation | Superseded by 0037 |
| [0014](0014-fog-of-war.md) | Fog of war: units seen by proximity, structures remembered once spotted | Gameplay | Superseded by 0032 |
| [0015](0015-synthesised-audio.md) | Synthesised WebAudio instead of sound files | Audio | Accepted, amended by ADR 0021 |
| [0016](0016-asymmetric-combat.md) | Asymmetric combat: AI shots roll to hit, player shots are ray casts | Combat | Accepted |
| [0017](0017-testing-strategy.md) | Testing with AI-vs-AI matches and scripted browser sessions | Quality | Accepted |
| [0018](0018-generated-stat-tables.md) | Stat tables in the docs are generated from config.js | Docs | Accepted |
| [0019](0019-input-abstraction.md) | One action layer for mouse, touch and controller | Input | Accepted |
| [0020](0020-merged-vertex-colour-models.md) | Models built from merged, vertex-coloured parts | Rendering | Accepted |
| [0021](0021-weapon-feel.md) | Weapon feel: shared-rig viewmodels, instanced tracers, layered synthesised sound | Combat | Accepted |
| [0022](0022-ai-siege.md) | The AI attacks in sieges: gather out of tower range, break the guards, then the objective | AI | Accepted, extended by ADR 0028 |
| [0023](0023-fast-soak-runs.md) | Fast soak runs: no rendering and fixed steps, so pacing is measured over many matches | Quality | Accepted |
| [0024](0024-navigation-rebuild.md) | Navigation on a 2 m clearance grid with size-aware paths | Simulation | Accepted |
| [0025](0025-suppression-and-cover.md) | Suppression and cover | Combat | Accepted |
| [0026](0026-fair-map.md) | A point-symmetric map, and the enemy handicap only against humans | Gameplay | Accepted |
| [0027](0027-effects-from-config.md) | Upgrade and research text is worked out from config, not written by hand | UI | Accepted |
| [0028](0028-ai-scouting-and-flanking.md) | The AI scouts before it attacks, sometimes flanks, and repairs between waves | AI | Accepted |
| [0029](0029-power-grid-and-engineers.md) | A power grid slows a base that outgrows it, and engineers capture and repair | Game | Accepted, extended by ADR 0030 |
| [0030](0030-walls-gates-and-ai-capture.md) | Walls, gates that open for one side, and engineers the AI and the player's own soldier can use | Game | Accepted |
| [0031](0031-apc-transport.md) | An APC carries one squad, whose soldiers leave the field while they ride | Game | Accepted |
| [0032](0032-grid-fog-and-artillery.md) | Grid fog of war, and artillery that fires at what its side can see | Game | Accepted |
| [0033](0033-settings-and-alerts.md) | Settings kept in the browser, opened by pausing; alerts you can jump to | UI | Accepted |
| [0034](0034-instanced-units.md) | Units draw through one InstancedMesh per part, while keeping their bone hierarchy | Rendering | Accepted |
| [0035](0035-soundscape.md) | A procedural soundscape (engines, wind, distant battle) and spoken announcements | Audio | Accepted |
| [0036](0036-key-rebinding-and-battle-feedback.md) | Keyboard rebinding, and battle feedback (scorch marks, rubble, deaths) | Input, rendering | Accepted |
| [0037](0037-fixed-timestep-and-seeded-simulation.md) | A fixed 30 Hz timestep with interpolated drawing, and a seeded simulation | Simulation | Accepted |
| [0038](0038-skirmish-setup-and-ai-personalities.md) | Skirmish setup, AI personalities and difficulty | AI, game flow | Accepted |
| [0039](0039-maps-river-and-pass.md) | Three maps: a river with fords and a mountain pass join the valley | World, game flow | Accepted |
| [0040](0040-controller-remapping.md) | Controller button remapping and a southpaw layout | Input | Accepted |
| [0041](0041-terrain-sight.md) | Hills, ridges and river banks block sight | Fog of war, world | Accepted |
| [0042](0042-one-versus-two.md) | 1v2: three teams on two sides | Game flow, AI, simulation | Accepted |
| [0043](0043-river-island-bridges-and-water.md) | The river reworked: an island with bridges, dry fords, and water with depth | World, rendering | Accepted |
| [0044](0044-save-and-load.md) | Save and load: a whole-match snapshot that carries on exactly | Simulation, UI | Accepted |
| [0045](0045-encyclopedia-from-config.md) | An in-game encyclopedia worked out from config.js | UI, docs | Accepted |
| [0046](0046-tutorial-mission.md) | A guided tutorial match | UI, gameplay | Accepted |
| [0047](0047-allied-commanders-attack-together.md) | Allied AI commanders attack together | AI | Accepted |
| [0048](0048-personality-tactics.md) | A tactic for each personality: walls, an assault APC, a spotter | AI | Accepted |
| [0049](0049-exact-obstacle-edges-and-infantry-avoidance.md) | Clearance from obstacles' real edges, and infantry that step around each other | Navigation | Accepted |
| [0050](0050-maps-as-data.md) | Maps are data: heights, water, cliffs, bridges and every object in one format | Maps, terrain | Accepted |
| [0051](0051-map-editor.md) | A map editor in the browser: brushes, objects, mirroring, a map check with the game's reach rules, files and play-test | Maps, tools | Accepted |
| [0052](0052-map-links.md) | Sharing maps as links that carry the whole map, and loading map files from the start screen | Maps, tools | Accepted |
| [0053](0053-editor-robustness.md) | A map editor that's hard to break: symmetry modes, drafts per tab, safe saving, guarded edits, strict map checks | Maps, tools | Accepted |
| [0054](0054-editor-precise-editing.md) | Precise editing: a properties panel, multi-select and group moves, copy and paste of objects and regions, a grid, a top view | Maps, tools | Accepted |
| [0055](0055-editor-tools-and-sizes.md) | More terrain tools (ramp, roughen, plateau with cliff edges, paint), water at up to 8 levels, small and large maps | Maps, tools | Accepted |
| [0056](0056-pooled-structures.md) | Structures draw through the instance pools | Rendering | Accepted |
| [0057](0057-detailed-models.md) | Detailed models replace built parts by name | Rendering | Accepted |
| [0058](0058-soldiers.md) | Soldiers from free models, at two levels of detail | Rendering | Accepted |
| [0059](0059-smoke-and-fire.md) | Smoke, fire and dust from one sheet of lit sprites | Rendering | Accepted |
| [0060](0060-scenery.md) | Detailed scenery, drawn only where the camera looks | Rendering | Accepted |
| [0061](0061-ground.md) | Textured ground, and capture points worth looking at | Rendering | Accepted |
| [0062](0062-phone-layout.md) | A layout for phones | HUD and input | Accepted |
| [0063](0063-bridges.md) | Timber bridges on stone piers | Rendering | Accepted |
| [0064](0064-at-teams-break-towers.md) | AT rockets break guard towers | Gameplay | Accepted |

## How the decisions connect

```mermaid
flowchart LR
    A0001[0001 Record decisions]
    subgraph Platform
      A0002[0002 Three.js static site] --> A0003[0003 ES modules, no bundler]
      A0002 --> A0011[0011 Procedural low-poly art]
      A0003 --> A0012[0012 DOM HUD]
      A0011 --> A0015[0015 Synthesised audio]
      A0011 -->|amended by| A0020[0020 Merged vertex-colour models]
      A0015 -->|amended by| A0021[0021 Weapon feel]
      A0020 --> A0021
      A0012 --> A0019[0019 Input abstraction]
    end
    subgraph Game
      A0004[0004 Squads everywhere] --> A0008[0008 Possession model]
      A0005[0005 Harvester economy] --> A0007[0007 Points as income, base victory]
      A0007 --> A0014[0014 Fog of war]
      A0008 --> A0016[0016 Asymmetric combat]
      A0006[0006 Grid A*] -->|amended by| A0024[0024 Clearance grid]
      A0016 --> A0025[0025 Suppression and cover]
      A0024 --> A0026[0026 Fair map]
      A0024 -->|amended by| A0049[0049 Real edges, avoidance]
      A0005 --> A0029[0029 Power and engineers]
      A0029 --> A0030[0030 Walls, gates, AI capture]
      A0030 --> A0031[0031 APC]
      A0014 -.->|superseded by| A0032[0032 Grid fog, artillery]
      A0032 --> A0041[0041 Terrain blocks sight]
      A0039 -->|amended by| A0041
      A0028 --> A0032
      A0019 --> A0033[0033 Settings and alerts]
      A0033 --> A0034[0034 Instanced units]
      A0034 --> A0056[0056 Pooled structures]
      A0034 --> A0057[0057 Detailed models]
      A0057 --> A0058[0058 Soldiers]
      A0057 --> A0060[0060 Scenery]
      A0050 --> A0061[0061 Ground]
      A0060 --> A0061
      A0061 --> A0063[0063 Bridges]
      A0043 --> A0063
      A0036 --> A0059[0059 Smoke and fire]
      A0033 --> A0035[0035 Soundscape]
      A0033 --> A0036[0036 Rebinding, battle feedback]
      A0036 --> A0040[0040 Controller remapping]
      A0024 --> A0030
    end
    subgraph Quality
      A0009[0009 Tuning in config.js] -->|amended by| A0018[0018 Generated stat tables]
      A0009 --> A0027[0027 Effects from config]
      A0018 --> A0045[0045 Encyclopedia]
      A0027 --> A0045
      A0045 --> A0046[0046 Tutorial]
      A0010[0010 Scripted AI] --> A0017[0017 AI-vs-AI testing]
      A0010 -->|amended by| A0022[0022 AI sieges]
      A0022 --> A0038[0038 Skirmish, personalities]
      A0022 --> A0064[0064 AT teams break towers]
      A0038 -->|amended by| A0048[0048 Personality tactics]
      A0038 --> A0039[0039 River and pass maps]
      A0039 --> A0042[0042 1v2, teams and sides]
      A0042 -->|amended by| A0047[0047 Allies attack together]
      A0039 -->|amended by| A0043[0043 River island, bridges, water]
      A0043 -->|amended by| A0050[0050 Maps are data]
      A0039 -->|amended by| A0050
      A0050 --> A0051[0051 Map editor]
      A0051 --> A0052[0052 Map links]
      A0051 --> A0053[0053 Editor robustness]
      A0053 --> A0054[0054 Precise editing]
      A0054 --> A0055[0055 Tools and sizes]
      A0022 --> A0028[0028 Scouting and flanking]
      A0017 --> A0023[0023 Fast soak runs]
      A0023 --> A0022
      A0013[0013 Variable timestep] --> A0017
      A0013 -.->|superseded by| A0037[0037 Fixed timestep, seeded]
      A0023 -->|amended by| A0037
      A0037 --> A0044[0044 Save and load]
      A0018 --> A0017
    end
    A0004 --> A0006
    A0016 --> A0009
```

## Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Proposed: open a PR with the ADR
    Proposed --> Accepted: merged
    Proposed --> Rejected: closed, but keep the file and explain why
    Accepted --> Amended: a later ADR changes part of it
    Accepted --> Superseded: a later ADR replaces it
    Amended --> Superseded
```

Never delete or rewrite an accepted ADR's decision. Add a new ADR and update the old one's status line to point at it.
