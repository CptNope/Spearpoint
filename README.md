# Spearpoint

A browser real-time tactics game built with Three.js. Command your squads from above like an RTS, then drop into **any soldier on the field**, in third or first person. Whoever you control becomes the tip of the spear: the squad forms up on you and follows. Leave that soldier and the AI takes over again.

**Play:** <https://cptnope.github.io/Spearpoint/> (once GitHub Pages is enabled for `main`)

> Prototype v0.1 · built for keyboard and mouse · no build step, just open `index.html`

## How a match works

Capture **A**, **B** and **C**. Every 3 seconds, each point you hold beyond the enemy's count costs them a ticket, and every soldier lost costs their side one. A side at zero tickets loses. Both bases send a fresh squad every 30 seconds, up to a cap.

## Controls

| Command view | In the field |
|---|---|
| **Left-click** a soldier to select their squad · drag to box-select · Shift to add | **WASD** move · **Shift** sprint · mouse to aim |
| **Right-click** ground to move, an enemy to attack | **Left-click** fire · **Right-click** steady aim |
| **Double-click** any soldier or **F** to take control | **V** switch between first and third person · wheel sets the camera distance |
| **WASD** or middle-drag to pan · **Q/E** rotate · wheel zoom | **Q/E** jump to the previous or next squadmate |
| **1–9** select a squad (tap twice to centre) · **Space** centre | **T** send your squad to the crosshair · **G** squad follows you or holds |
| **H** halt the selected squads · minimap: click to look, right-click to order | **R** reload · **Tab** back to command view |
| **P** pause · **M** mute | **1–9** jump to that squad's leader |

You can also click any soldier in the squad panel to take control of them. If the soldier you control dies, you move to the next soldier in that squad.

## Architecture

Everything lives in `index.html`. Three.js r128 loads from cdnjs, and there is nothing to build.

### View modes

```mermaid
stateDiagram-v2
    [*] --> Command: Deploy
    Command --> ThirdPerson: double-click / F / squad panel
    ThirdPerson --> FirstPerson: V
    FirstPerson --> ThirdPerson: V
    ThirdPerson --> Command: Tab
    FirstPerson --> Command: Tab
    ThirdPerson --> ThirdPerson: Q / E (another squadmate)
    FirstPerson --> FirstPerson: Q / E (another squadmate)
    ThirdPerson --> Command: whole squad wiped out
    FirstPerson --> Command: whole squad wiped out
```

### Who a soldier follows

```mermaid
flowchart TD
    U[Soldier] --> P{Possessed by player?}
    P -- yes --> I[Keyboard + mouse input]
    P -- no --> L{Squad leader?}
    L -- yes --> O{Squad order}
    O -- move --> M[Walk to order point]
    O -- attack --> A[Close to 70% range of target squad]
    O -- none --> H[Hold, fight from position]
    L -- no --> Q{Squad has a hold point?}
    Q -- yes, set with T or G --> S1[Formation slot around hold point]
    Q -- no --> S2[Formation slot around the leader, player or AI]
    M & A & H & S1 & S2 & I --> C[Combat: scan, line of sight, aim, fire, reload]
```

### Frame loop

```mermaid
sequenceDiagram
    participant R as requestAnimationFrame
    participant S as sim(dt ≤ 50 ms)
    participant C as camera
    participant H as HUD
    R->>S: player input, unit AI, separation and collision
    S->>S: captures, tickets, enemy squad thinking, spotting, reinforcements
    R->>C: target pose for the current mode, fly-to blend, FOV, shadow follow
    R->>R: tracers, WebGL render
    R->>H: overlay (health bars, order lines), minimap, squad panel (5 Hz)
```

### Code map (inside `index.html`)

| Section | What it holds |
|---|---|
| Terrain | Heightfield `hgt()`, a cached grid, and `groundY()`, which returns the exact height on the mesh's triangles |
| Obstacles | Instanced trees and rocks, bunkers, and a spatial hash used for collision and line of sight |
| Units | `ROLES`, `ROSTER`, `SLOTS`, `CALLS` tables, the `Unit` record and `spawnSquad()` |
| Brains | `unitAI`, `combat`, `findTarget`, `aiThink` (enemy objectives) |
| Player | `possess`, `toCommand`, `playerUpdate`, `playerFire`, `sendSquad`, `toggleFollow` |
| Camera | `camDesired()` for each mode, plus the fly-to blend in `updateCamera()` |
| HUD | Squad panel, scoreboard, crosshair, overlay canvas and minimap |

## Roadmap

See [`PROMPT.md`](PROMPT.md) for the full design brief. Next up:

- **v0.2 Tactics:** suppression, cover around objectives, queued waypoints, squad stances, enemy flanking
- **v0.3 Combined arms:** an APC the squad can mount, AT soldiers, explosions
- **v0.4 Feel:** layered audio, decals, better deaths, a settings menu
- **v0.5 Content:** more maps, skirmish setup, difficulty levels

## Run locally

Open `index.html` in a browser, or serve the folder with any static server (`npx serve .`). To publish, enable GitHub Pages on `main`, root folder.

## License

MIT © 2026 Jeremy Anderson, see [LICENSE](LICENSE).
