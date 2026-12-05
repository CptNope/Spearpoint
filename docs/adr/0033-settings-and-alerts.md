# ADR 0033: Settings kept in the browser, opened by pausing; alerts you can jump to

- **Status:** Accepted, extended by [ADR 0035](0035-soundscape.md) (sound settings, voice lines on alerts) and [ADR 0036](0036-key-rebinding-and-battle-feedback.md) (keyboard bindings)
- **Date:** 2026-12-05
- **Area:** UI

## Context

- **Roadmap:** v0.6 lists a settings menu (sensitivity, invert Y, shadow quality, render scale, volume, stored in localStorage) and alerts (minimap pings, Space jumps to the last alert). Control rebinding also asks for per-device sensitivity and invert Y.
- **Hard-coded values:**
  - **Look speed:** fixed per device (mouse 0.0024 rad per pixel, controller 2.9 rad/s, touch 0.0052).
  - **Graphics:** shadows were always a 2048 map; pixel ratio was capped at 1.75.
  - **Sound:** there was no volume, only mute.
- **Toasts and places:** events like "Barracks under attack" already raised toasts, but nothing said where.

## Decision

- **Settings** (`settings.js`):
  - **What's in it:** mouse, controller and touch look sensitivity (30–250%), invert vertical look, shadows (high 2048, low 1024, off), render scale (50–100% of the pixel ratio) and volume (a gain after the compressor).
  - **Applied at once:** every change applies immediately and is saved under `spearpoint.settings.v1`. Storage access is guarded, because it can be unavailable or throw; without it the settings still apply for the session.
  - **Opening the panel:**
    - **No separate menu:** the panel opens from **Settings** on the start screen, and whenever the game is paused, whichever device paused it (P, the touch Pause button, a controller's Start). Pausing exits pointer lock so the mouse can use it.
    - **Controller:** in the panel, the d-pad moves focus and changes values, A presses buttons and B resumes.
- **Alerts** (`alert()` in `hud.js`): a toast with a place.
  - **Sources:** they replace the toasts for structures under attack, complete, destroyed or captured, squads lost and units ready. There's a new "under fire" alert for your squads and vehicles: at most one per squad every 25 s, and not for the squad you're leading.
  - **Signals:** each alert pings the minimap with two expanding rings for 4 s. Bad ones beep (two tones, at most every 6 s).
  - **Jumping:** **Space** in the command view jumps to the newest alert of the last minute, and pressing again steps through older ones. With no recent alerts it keeps its old job of centring on the selection. A controller uses the left-stick click in the command view.
  - **Toasts:** on touch screens, which have no Space key, an alert's toast is tappable. With a mouse it stays click-through: a clickable toast at the top of the screen swallowed orders meant for the map, which a test caught. Alert toasts stay 5 s instead of 3 and say how to jump there.

## Consequences

- **Good:**
  - Players can fix the two most common comfort problems: look speed and invert Y.
  - Weak machines can drop shadows and render scale.
  - Alerts make a base under attack findable from anywhere on the map.
- **Cost:**
  - **No rebinding:** button and key remapping (the rest of "Control rebinding") isn't done.
  - **One profile:** settings are per browser, not per player.
  - **Space changed:** Space used to centre on the selection and now does so only when there's no recent alert. With alerts, centring on your army is the army list's double-click or a group key tapped twice.
- **Measured for the next item:** with about 190 units on the field the game makes 1,227 draw calls per frame (82 at the start). The roadmap target for instanced infantry is under 400.
- **Related:** [ADR 0019](0019-input-abstraction.md) (input devices), [ADR 0021](0021-weapon-feel.md) (audio).
