# ADR 0032: Grid fog of war, and artillery that fires at what its side can see

- **Status:** Accepted, extended by [ADR 0041](0041-terrain-sight.md) (terrain blocks sight)
- **Date:** 2026-12-05
- **Area:** Game
- **Supersedes:** [ADR 0014](0014-fog-of-war.md)

## Context

- **ADR 0014's model:** units were seen by distance to any friendly unit, with no memory of explored ground.
- **Its known leak:** enemy structures rendered in 3D before they were scouted.
- **The roadmap:** it paired artillery with "grid fog of war, which replaces the proximity model". Artillery that outranges everything only makes sense if spotting is a real, visible mechanic. Someone has to find the target, and the player has to see where their side can see.

## Decision

- **The grid** (`fog.js`): each side has a 4 m grid (110 × 110), holding `vis` (seen now) and `explored` (ever seen).
  - **Stamping:** every 0.3 s each side stamps a disc for each unit and finished structure.
  - **Sight radii:** infantry and vehicles 60 m, scout cars 95 m, artillery 40 m. Structures see 45 m and towers 65 m, measured past their edge.
  - **Lookups:** `visibleTo(team, x, z, r)` is one array lookup (five for a structure's footprint), replacing a distance check against every friendly unit.
  - **No occlusion yet:** hills and trees don't block sight.
- **What it drives:**
  - **Visibility:** enemy units are `seen` while visible. Enemy structures become `known` once visible, and both sides' `spotted` (ADR 0028) come from the grids.
  - **Unknown structures:** enemy structures that aren't `known` aren't drawn in 3D, which closes ADR 0014's leak.
  - **Close-up units:** the old rule stays, so in first or third person you still see enemy units within 95 m of the soldier you control.
- **Drawing it:**
  - **The texture:** your side's grid becomes a 110 × 110 texture, 3 × 3 blurred so cell edges don't show.
  - **The scenery:** the terrain, trees, rocks and ore are darkened by it through `onBeforeCompile`, instancing included. Unexplored ground is 22% bright, explored ground out of sight about 60%.
  - **Strength:** full in the command view, 40% in first and third person, where you see through a soldier's eyes.
  - **Minimap:** it gets the same shroud.
  - **Spectating:** AI-vs-AI spectating (`G.auto`) shows no fog.
- **Artillery:**
  - **The vehicle:** 1,100 credits, needs a level 2 factory. 650 health, 4.6 m/s.
  - **The howitzer:** 35–150 m range, one shell every 6.5 s, 210 damage (×1.15 on structures, ×0.55 on infantry, ×0.6 on vehicles). Splash of 7 m that reaches structures too.
  - **Targets:** enemy units its side can see right now, by anyone's eyes, or enemy structures its side has spotted (structures don't move). No line of sight is needed.
  - **Firing rules:** only when stopped, never inside the minimum range. Shells land within 3.5% of the distance, so about 5 m at full range, and fly a parabola.
  - **Attack orders:** an attack order halts once the target is in its range band, rather than closing to see it.
- **Artillery you control:**
  - **Aiming:** the gun turns with the mouse, and the camera's pitch sets the range (down 35 m, up 150 m). Aiming a crosshair at the ground 150 m away from a 3 m eye height would be far too sensitive.
  - **Feedback:** a ring marks the landing spot and the HUD shows the range. Hand-aimed shells scatter half as much.
- **AI:** one artillery piece once it has two tanks. It joins waves as a heavy unit, so its attack orders halt it at range.

## Consequences

- **Good:**
  - Scouting is now visible and meaningful: ground you've seen, ground you haven't, and a scout car's job.
  - Artillery outranges every tower, so a turtled base has an answer that rewards spotting rather than numbers.
  - The fog texture is cheap to update: 12,100 cells every 0.3 s.
- **Measured:**
  - **First tuning:** ×1 against infantry and up to two pieces per AI. AI-vs-AI games dragged, with 6 of 48 over 25 min.
  - **Control:** a batch with AI artillery off had none over 25 min. Artillery at home shelled every incoming wave, so it favoured defence.
  - **Final tuning:** ×0.55 against infantry and ×0.6 against vehicles, one piece per AI. That gave 22 of 24 in 10–25 min, median 18.5.
  - **AI use:** the AI fires 8–14 shells a match.
  - **Win balance:** blue has won 37 of 96 since the fog change. The grid is mirror-symmetric (400 of 400 mirrored points agree), so it's recorded to watch.
- **Cost:**
  - **No terrain occlusion:** a hill doesn't block sight. Worth adding once there are maps where it matters.
  - **Uneven shading:** only static scenery is fogged. Units and structures aren't darkened; enemy ones are hidden instead.
  - **Light AI use:** the AI uses artillery lightly. It doesn't place spotters on purpose; it relies on its waves.
- **Related:** ADR 0014 (superseded), ADR 0028 (spotting, scouting), ADR 0022 (sieges).
