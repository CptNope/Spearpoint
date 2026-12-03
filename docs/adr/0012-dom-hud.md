# ADR 0012: HUD in the DOM, re-rendered at 5 Hz, with pointerdown delegation

- **Status:** Accepted
- **Date:** 2026-12-03
- **Area:** UI

## Context

The HUD has many panels (resources, army list, build menu, command card, minimap, crosshair) whose contents change constantly. It needs to be crisp at any DPI and easy to restyle.

## Decision

Panels are plain HTML and CSS. `hudSlow()` rebuilds their `innerHTML` at 5 Hz and skips the DOM write when the HTML string is unchanged. Values that change every frame (credits, crosshair spread, damage tint) are set directly in `hudFast()`. Clicks use **`pointerdown` delegation on the panel containers**, because a `click` can be lost if the button is replaced between mousedown and mouseup. Health bars and order lines draw on a 2D overlay canvas; the minimap is its own canvas.

## Consequences

- **Good:** Real text, CSS layout and focus styles come for free.
- **Good:** Panels are cheap to restyle and responsive with media queries.
- **Cost:** Buttons fire on press, not release. This differs from the web norm but suits a game.
- **Cost:** Rebuilding strings at 5 Hz is fine now; a large army list may need keyed updates later.

## Alternatives considered

Draw the HUD in WebGL or canvas: crisper control over pixels, but text, layout and accessibility all become manual work. A UI framework (React or Preact): needs a build step, which goes against ADR 0003.

## Related

- [ADR 0003](0003-es-modules-without-bundler.md)
