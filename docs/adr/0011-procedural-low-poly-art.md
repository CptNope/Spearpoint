# ADR 0011: Procedural low-poly art, no asset pipeline

- **Status:** Accepted, amended by [ADR 0020](0020-merged-vertex-colour-models.md)
- **Date:** 2026-12-03
- **Area:** Rendering

## Context

Every unit, building, tree, rock and crystal needs a model. Jeremy's other games use vector or pixel styles, and there's no artist or modelling pipeline for this project.

## Decision

Build every mesh in code from Three.js primitives (boxes, cylinders, cones, spheres, octahedra) with `flatShading` and a small fixed palette (`src/models.js`). Team colour comes from three materials per team. Scenery (trees, rocks, ore crystals) uses `InstancedMesh`. The only textures are canvas-drawn capture-point labels.

## Consequences

- **Good:** Zero download weight for art. The whole game is about 130 KB of unminified JavaScript.
- **Good:** The style is consistent by construction, and a new unit is a 10-line function.
- **Good:** Silhouettes read well from the command view.
- **Cost:** Infantry are about 9 meshes each, not instanced, so draw calls grow with army size (see the known issues).
- **Cost:** Limited expressiveness: no rigging, so animation is limited to swinging legs and recoil.

## Alternatives considered

glTF models from Meshy or Blender: richer, but they add an asset pipeline, licensing and loading time. Sprites or billboards: clash with first-person views.

## Related

- [ADR 0002](0002-three-js-static-site.md)
