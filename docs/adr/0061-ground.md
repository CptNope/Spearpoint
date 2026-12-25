# ADR 0061: Textured ground, and capture points worth looking at

- **Status:** Accepted
- **Date:** 2026-12-25
- **Area:** Rendering

## Context

With detailed units, structures and scenery (ADR 0057 to 0060), the ground was the plainest thing on screen: one flat colour per grid corner, with facets on the hills. Capture points were a black stick and a grey rectangle. The map editor still drew plain shapes.

The ground covers most of the screen, so whatever is added to it is paid for in almost every pixel, on phones and integrated graphics too. Its colours also carry meaning: they show height, water, cliffs, roads and paint, and the minimap uses the same ones.

## Decision

- **`groundColor` still decides the colour of the ground.** Textures only make a spot lighter, darker, warmer or cooler than that. Every texture averages the same grey, and the shader divides by it, so the map, the minimap and the editor's paint keep their colours.
- **Four textures: grass, dirt, rock and sand**, 512 pixels for every 6 m, in one picture with the mottling below: about 370 KB. `groundColor` also says what each grid corner is made of, and the shader blends them. Where two meet, the taller one shows through.
- **`tools/ground/ground.py` draws them** from noise, scattered pebbles and 15,000 blades of grass. They repeat without a seam, which a picture from an image model doesn't.
- **Steep faces are always rock, seen from the side.** The other three are painted from above and would smear down a cliff.
- **A fifth texture of soft mottling, laid over the others at six times the size, hides the repeats**, and the detail fades from high up so units stand out.
- **The land beyond the map starts on the map's own edge**, corner for corner, and settles into low hills.
- **`src/flags.js` builds the capture points** in code, for the game and the editor: the base, pole and lamps are one mesh, the line and lamps follow the ground, and the flag is moved by its shader.
- **`src/glb.js` reads the detailed models**, so the editor can use them without loading the game.
- **Materials with a shader change of their own keep it in `userData.shader`**, so the fog of war (`fogMaterial`) adds to it instead of replacing it.

## Consequences

- **Good:** the ground reads as grass, gravel and rock up close, and nothing about play changes: heights, obstacles and the simulation are the same.
- **Cost:** two texture reads for a pixel of grass, up to seven where everything meets, and 7,900 triangles for the land beyond the map. On a laptop with Intel Iris Xe graphics, at 1920 × 912, drawing a frame took 4.5 to 6 ms before and after: no difference that could be measured. Phones haven't been measured.
- **There's a setting:** Settings → Graphics → Ground textures. It starts switched off in browsers with no graphics card, where the ground costs half as much again to draw.
- **Without WebGL 2, or until the picture loads,** the ground is drawn in its plain colours, as it is with `?art=0`.
- **Bridges** are still plain boxes.
