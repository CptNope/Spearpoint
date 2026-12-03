# ADR 0002: Three.js on a static site, loaded from a CDN

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Rendering

## Context

The game must run on GitHub Pages and open instantly in a browser, like Jeremy's other games (Nullstorm, Iron Verdict, Voltline). It needs real 3D with shadows, fog and a camera that switches between RTS, third-person and first-person views.

## Decision

Use **Three.js 0.160** loaded from jsDelivr through an `<script type="importmap">`. All geometry is procedural low-poly. There are no model files or textures, apart from canvas-drawn labels.

## Consequences

- **Good:** Zero install: open `index.html` from any static host.
- **Good:** The procedural art keeps the repo tiny and the visual style consistent.
- **Cost:** Depends on jsDelivr being reachable (a fallback message shows after 12 s).
- **Cost:** Lighting values follow the physically based units of r155 and later, so the old r128 numbers from v0.1 were retuned.

## Alternatives considered

Babylon.js: heavier, and its tooling assumes a bundler. PlayCanvas: editor-centric. Unity WebGL: huge downloads and no GitHub Pages simplicity.

## Related

- [ADR 0003](0003-es-modules-without-bundler.md)
- [ADR 0011](0011-procedural-low-poly-art.md)
