# ADR 0003: Native ES modules without a bundler

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** Code structure

## Context

v0.1 was a single 600-line HTML file. v0.2 adds an economy, base building, AI and vehicles, about 2,500 lines in total. One file was becoming hard to edit safely.

## Decision

Split the code into `src/*.js` native ES modules, loaded by the browser with `<script type="module" src="src/main.js">`. No npm, Vite or build step. `three` resolves through the import map.

## Consequences

- **Good:** Each system lives in its own file, which makes reviews and AI-assisted edits more focused.
- **Good:** GitHub Pages still serves the repo as-is.
- **Cost:** Opening from `file://` doesn't work (module CORS), so use any static server or the Pages URL.
- **Cost:** No tree-shaking or minifying. Acceptable at this size.
- **Cost:** Circular imports exist (for example hud ↔ sim). They are safe only because no module calls another at import time, and that rule must be kept.

## Alternatives considered

Keep one file: simplest, but painful past about 1,000 lines. Vite: best developer experience, but adds a build workflow to Pages and node_modules to every session. Revisit if the code passes about 8k lines or needs TypeScript.

## Related

- [ADR 0002](0002-three-js-static-site.md)
- [ADR 0012](0012-dom-hud.md)
