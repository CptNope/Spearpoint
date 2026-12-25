# ADR 0058: Soldiers from free models, at two levels of detail

- **Status:** Accepted
- **Date:** 2026-12-24
- **Area:** Rendering

## Context

Soldiers were the last units built from boxes. There can be about 200 of them, so they decide what a battle costs to draw. Free, public domain (CC0) figures by Quaternius have almost exactly the same hip, knee and shoulder heights as ours.

## Decision

- **`tools/models/soldiers.py`** poses the figure's arms on each weapon, then cuts it into the parts the game already animates: body, thighs, shins, and arms with weapon. Animation code is unchanged.
- **No textures:** a colour per corner, like the built parts, with the team's colours marked and filled in when the file loads.
- **Two levels of detail, chosen per soldier each frame:** about 3,200 triangles within 40 m of the camera, and about 540 beyond it. The box soldier was 766. Zooming in (a scope) moves the line out.
- **First person uses the same weapon**, without the right sleeve, which would fill the screen. The file says how high each weapon's sights are, so aiming lines up.
- **Marksmen are a different figure and engineers wear a yellow helmet**, so they're easier to pick out.
- **Vehicle wheels** are their own part per vehicle (`WHEELS` in `models.js`), and turn at the right speed for their size.

## Consequences

- **Good:** an army seen from the command view costs less than it did with box soldiers.
- **Cost:** 245 KB for all soldiers and weapons, and up to twice the draw calls for infantry when some are near and some far.
- **Rule:** muzzle points, hip, knee and shoulder heights stay as they are in `models.js`, because the simulation uses them.
