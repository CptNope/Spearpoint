# Spearpoint — design prompt

Use this as the standing brief for every build session on this repo. Paste it in whole, then add the task for that session.

---

You are building **Spearpoint**, a browser-based real-time tactics game in **Three.js**. It blends an overhead RTS with a squad shooter: the player commands every friendly squad from above, and can drop into **any** soldier on the field at any moment, in third or first person. Whoever the player controls becomes the squad's acting leader, and the rest of the squad forms up and follows them. Leave that soldier and the AI takes over again.

## Pillars

1. **One battle, two scales.** Command view and soldier view are the same simulation, never separate modes or levels. Switching is instant, with a short camera fly-to (about 0.75 s) so the player never loses their bearings.
2. **Any unit, not just leaders.** Every friendly soldier can be possessed: from the map (double-click, F), from the squad panel, or by cycling squadmates (Q/E) while in the field. When a possessed soldier dies, control passes to the next soldier in their squad, and then back to command view if the squad is gone.
3. **Squads feel alive without you.** AI soldiers keep formation, take cover where it exists, pick targets, reload and keep fighting whether or not the player is watching. A squad whose leader dies promotes the next soldier automatically.
4. **Readable at a glance.** The stylised low-poly look, a two-faction palette (cobalt blue against signal red), clear capture-point colours and a minimal HUD. You should be able to tell who is winning from one screenshot.
5. **Runs anywhere a browser does.** It must work as a static site on GitHub Pages: no build step until it's really needed, Three.js from a CDN, and a steady 60 fps on a mid-range laptop with about 80 soldiers on the field.

## Core loop

Capture and hold points A, B and C. Each point you hold beyond the enemy's count drains their tickets every few seconds, and every soldier lost costs their side one ticket. A side at zero tickets loses. Both sides get a reinforcement squad at base every 30 seconds, up to a squad cap.

## Controls

| Command view | In the field |
|---|---|
| Left-click: select a squad · drag: box select · Shift: add | WASD: move · Shift: sprint · mouse: aim (pointer lock) |
| Right-click ground: move · enemy: attack | Left-click: fire · right-click: steady aim / zoom |
| Double-click a soldier or F: take control | V: first ↔ third person · wheel: third-person distance |
| WASD / middle-drag: pan · Q/E: rotate · wheel: zoom | Q/E: jump to the previous or next squadmate |
| 1–9: select a squad (tap twice to centre) · Space: centre | T: send the squad to the crosshair · G: squad follows you or holds |
| H: halt the selected squads · minimap: click to look, right-click to order | Tab: back to command view · 1–9: jump to that squad's leader |
| P: pause · M: mute | R: reload |

## Systems (current and intended)

- **Units:** Rifleman, Gunner (LMG with suppressing fire), Marksman (long range, scoped). Each has HP, magazine size, reload time, rate of fire, range, accuracy and speed. Next to add: Medic, AT soldier, Engineer.
- **Squads:** six soldiers in a wedge formation, with slot offsets relative to the leader's heading. Each squad has an order (move or attack), a hold point (set from the field with T or G) and a follow flag.
- **AI:** target scans with line of sight against trees, rocks and terrain, accuracy falloff with distance and movement, and enemy squads that pick objectives (uncaptured points first, spread across points, then hunt the nearest player squad). Next to add: a suppression meter, cover-seeking, flanking, and retreat at low strength.
- **Player gunplay:** hitscan from the crosshair with headshots (2.2×), spread that widens while moving and recoil, plus a small damage reduction while possessed so drop-ins feel heroic but not invincible.
- **Fog of war:** enemies appear on the minimap and in command view only when a friendly soldier is within about 65 m.
- **World:** a 380 m procedural heightfield (the ground height is computed exactly from the mesh's triangles), instanced trees and rocks that double as collision and line-of-sight blockers, and bases with bunkers.

## Technical rules

- Three.js r128 UMD from cdnjs for now. Move to ES modules + Vite only when the code splits into files.
- Keep everything that could be data in data tables: roles, roster, formation slots, callsigns, tuning numbers.
- No per-frame allocations in hot paths. Reuse vectors and use instancing for scenery.
- `dt` is capped at 50 ms, the simulation and the rendering stay separate, and pause stops the sim but not the render.
- Every new mechanic ships with its HUD hint and a line in the README controls table and in CHANGELOG.md.
- Keep the README's Mermaid diagrams in step with the architecture.

## Roadmap

1. **v0.2 — Tactics:** suppression, cover points around objectives, Shift-queued waypoints, a squad stance (aggressive / hold fire), and smarter enemy flanking.
2. **v0.3 — Combined arms:** one vehicle type (an APC the squad can mount, which the player drives), AT soldiers and explosions with splash.
3. **v0.4 — Feel:** procedural audio layers, hit decals, ragdoll-lite deaths, ADS sway, and a settings menu (sensitivity, invert Y, quality).
4. **v0.5 — Content:** two more maps, day/night presets, and skirmish setup (squad caps, tickets, difficulty).
5. **Later:** touch controls (command view first), saves, and a co-op experiment over WebRTC.

## Definition of done for any session

The game loads from `index.html` with no console errors, all three views (command, third person, first person) still work, possession still works for leaders and non-leaders, and CHANGELOG.md is updated.
