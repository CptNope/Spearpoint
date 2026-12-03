# Changelog

All notable changes to Spearpoint are listed here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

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
