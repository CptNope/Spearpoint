# ADR 0057: Detailed models replace built parts by name

- **Status:** Proposed. Amends [ADR 0011](0011-procedural-low-poly-art.md)
- **Date:** 2026-12-24
- **Area:** Rendering

## Context

ADR 0011 built every model in code because there was no modelling pipeline. There is one now: a concept image turned into a textured mesh by TRELLIS.2 in a local ComfyUI. Its raw models (60,000 triangles, a 4096 texture, about 25 MB) are far too heavy for a game that draws up to a hundred units in a browser.

## Decision

- **`tools/models/shrink.py`** turns a raw model into a game model: it splits it into the parts the game moves, drops surfaces nobody can see, cuts triangles, and bakes the raw paint and shading onto one 1024 texture. Settings per model are in `tools/models/*.json`.
- **Tracks are a plain shape with the wheels baked on.** Wheels cut to a few hundred triangles turn into spikes.
- **`src/art.js` loads models in the background and swaps them into the pools by part name** (`tankhull_0`, `hq_1`). Code that builds and animates units is unchanged, and units already on the field change too.
- **The models built in code stay** as the fallback: while loading, if a file fails, or with `?art=0`.
- **Team colour:** models are painted with saturated blue, which the shader swaps for the team's colour, so all teams share one texture.
- No glTF loader: `art.js` reads only what `shrink.py` writes.

## Consequences

- **Good:** far more detail at the same number of draw calls.
- **Cost:** about 230 KB of download per model, and 3–15 times the triangles of the built part.
- **Cost:** two looks side by side until more models are replaced.
- **Rule:** a new model has to keep the built part's pivot and muzzle point, because the simulation uses those.
