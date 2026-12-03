# Changelog

All notable changes to Spearpoint are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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
