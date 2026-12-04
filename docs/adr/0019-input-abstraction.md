# ADR 0019: One action layer for mouse, touch and controller

- **Status:** Accepted
- **Date:** 2026-12-04
- **Area:** Input

## Context

Jeremy asked for touch and controller support. Mouse handlers already contained the RTS logic (select, order, box select, place), and the possessed unit read keyboard keys directly. Copying that logic into three device handlers would drift.

## Decision

`input.js` exposes **device-neutral actions**: `clickAt(x, y)` (select, or take control on a second tap of the same squad within 380 ms), `commandAt(x, y, amove)`, `boxSelect`, `updatePlacing` and `confirmPlacing`. Mouse, touch (`touch.js`) and controller (`gamepad.js`) all call these. Direct control reads an **analog input state** (`G.input.moveX`, `moveY`, `sprint`) that touch and controller write, alongside the keyboard; look input writes `G.yaw` and `G.pitch` directly. `G.firing` (held) and `G.fireQueued` (pressed) cover automatic and semi-automatic weapons. The **last device used** (`kbm`, `touch` or `pad`) sets a body class that switches HUD hints and on-screen controls. The controller's command view uses a **virtual cursor** that presses whatever HUD button is under it, so every menu works without separate controller UI.

## Consequences

- **Good:** Selection and order rules live in one place, and every device gets new commands for free.
- **Good:** The controller cursor makes the build menu, command card, army list and minimap usable with no extra UI.
- **Good:** Touch and controller are covered by an automated test (`tests/input_test.py`) using emulated touches and a fake gamepad.
- **Cost:** Browsers send emulated mouse events after touches, so mouse handlers ignore input for 900 ms after a touch (`recentTouch()`).
- **Cost:** No rebinding yet; mappings are fixed in `gamepad.js` (roadmap v0.6).
- **Cost:** Light aim assist (look speed drops to 45% over an enemy) applies only to controller and touch.

## Alternatives considered

Separate code paths per device: faster to start, but they'd drift. A full input-mapping library: overkill without rebinding UI.

## Related

- [ADR 0012](0012-dom-hud.md)
- [ADR 0008](0008-possession-model.md)
