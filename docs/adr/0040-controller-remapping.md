# ADR 0040: Controller button remapping and a southpaw layout

- **Status:** Accepted
- **Date:** 2026-12-06
- **Area:** Input
- **Extends:** [ADR 0036](0036-key-rebinding-and-battle-feedback.md) (keyboard rebinding), [ADR 0033](0033-settings-and-alerts.md) (the settings panel)

## Context

- **Keys yes, buttons no:** v0.6 made every keyboard key rebindable (ADR 0036), but the controller's buttons were fixed in `gamepad.js`. That left left-handed players and anyone with a different habit or a worn button without recourse (known issue #52).
- **Context-dependent buttons:** the same button does different things in the command view (A selects) and in the field (A interacts).
- **A lockout risk:** a bad binding mustn't stop someone reaching the settings panel to undo it.

## Decision

- **25 actions,** each with a default button and the view it applies in: 13 for the command view, 11 for the field, 1 (mute) everywhere. They're listed in `bindings.js` next to the keyboard actions. Every in-play read in `gamepad.js` goes through `btn(action)`.
- **Same rules as the keyboard:** a button another action uses in the same view swaps the two, and the panel says so. Command-view and field actions can share a button, as they always have.
- **Can't lock yourself out:**
  - **Start is reserved:** it always pauses, so it can't be bound.
  - **The panel always works:** while it's open (paused, or from the start screen), the d-pad, A and B always navigate it, whatever is bound.
  - **Cancel:** pressing Start while a binding is waiting cancels it.
- **Binding from the panel:** a Controller section in Settings (Command view, In the field, Everywhere). Click a row, or press A on it with the controller, then press the new button. A controller user stays on the same row afterwards, so they can carry on with the d-pad.
- **Southpaw:** an option that swaps the sticks, so you move and point with the right stick, and look and pan with the left. The stick clicks swap with them, so sprint stays on the stick you move with. Bindings are stored in the standard layout and translated (`phys`), so turning southpaw on and off never scrambles them.
- **Button names:** Xbox names (A, B, X, Y, LB, RT, View…) by default, and PlayStation symbols (✕, ○, □, △, L1, R2, Share…) when the controller identifies as one.
- **On screen:** the help line builds its controller hints from the current bindings and stick layout.
- **Saved** with the other settings, and reset by Restore defaults (which also turns southpaw off).

## Consequences

- **Good:**
  - Every controller action can move, and the hints always show the real buttons.
  - The two mapping systems behave the same way, so there's one set of rules to learn.
- **Guarded:** `tests/pad_remap_test.py`, 13 checks, with an emulated controller. It covers:
  - **Binding:** 25 actions listed, binding by button press, the swap message, views keeping separate buttons, Start cancelling, and binding with the pad alone.
  - **Applied:** kept after a reload, the new button working in play, southpaw moving the soldier with the right stick, and the help line following.
  - **Reset and names:** Restore defaults, and PlayStation names.
- **Costs:**
  - **Remapping, not changing:** the sticks themselves can only be swapped as a pair. Triggers can't be turned into buttons with a different threshold.
  - **Device emulation:** it's only been tested with an emulated controller, like the rest of controller support (known issue #22).
- **Related:** [ADR 0036](0036-key-rebinding-and-battle-feedback.md), [ADR 0033](0033-settings-and-alerts.md).
