# ADR 0035: A procedural soundscape (engines, wind, distant battle) and spoken announcements

- **Status:** Accepted
- **Date:** 2026-12-05
- **Area:** Audio

## Context

- **What existed:** the game had only one-shot sounds: layered procedural gunfire (ADR 0021) and UI blips. Between shots it was silent, and vehicles made no sound at all.
- **Roadmap:** v0.6 asks for engines, ambience and short voice lines such as "Unit ready" and "Base under attack".
- **Constraints:**
  - **No assets:** the project ships no audio files and has no build step.
  - **Easy to verify:** whatever is added must be checkable in a headless test.

## Decision

- **Everything is procedural Web Audio,** in a new `soundscape.js` that feeds the existing master compressor and volume (ADR 0033).
- **Engines:**
  - **Voices:** four voices, each a sawtooth with a square sub-octave through a low-pass filter.
  - **Assignment:** each frame they go to the vehicle you drive first, then the nearest vehicles within 90 m of the listener.
  - **The listener:** in the command view it's the spot the camera looks at (you hear what you watch), because the camera itself is 100 m or more up. In the field it's the camera.
  - **Pitch and tone:** pitch and filter rise with speed. Tanks and artillery are lowest (32–34 Hz), then harvesters, APCs and scout cars. Your own vehicle is louder and brighter.
- **Ambience:**
  - **Wind:** band-passed noise, louder and brighter the higher the camera, with a slow gust.
  - **Distant battle:** a low-passed roll that follows a "heat" value. Every shot anywhere on the map adds to it, heard or not.
  - **Fading:** heat decays on the audio clock, not the game's clamped frame step, so the fade takes the same real time on a slow machine.
- **Voice lines:**
  - **The engine:** the browser's speech synthesis, slightly fast and low, at the master volume. Each line has its own throttle, and an urgent line interrupts a routine one.
  - **When they play:** alerts (ADR 0033) carry an optional line:
    - "Unit ready" and "Construction complete" (not for wall segments).
    - "Base under attack" (urgent, at most every 20 s).
    - "Unit lost", "Structure lost" (urgent), "Enemy structure destroyed" and "Structure captured".
    - The power grid says "Low power" (urgent) and "Power restored".
  - **Not voiced:** "under fire" stays unvoiced; it would be constant in a battle.
- **Settings:**
  - **Engines and ambience:** one slider for both. Engines run at 1.4× the ambience level so they sit above the wind.
  - **Voice announcements:** an on/off toggle.
- **Muting and pausing:** mute, pause and the end screen fade every continuous layer to silence.

## Consequences

- **Good:**
  - The battlefield sounds alive between shots, and a fight across the map is audible as a rumble.
  - Vehicles finally sound like vehicles, including the one you drive.
  - Key events are announced without looking at the screen.
- **Guarded:** `tests/audio_test.py` reads each layer's live gain and frequency, and records speech through a fake speech engine. It checks:
  - An engine voice for a nearby tank that rises with speed, and one always for the vehicle you drive.
  - The rumble swelling with shooting and dying away.
  - One "Base under attack" within the throttle, and "Unit ready".
  - Muting, the voice toggle and the ambience slider.
- **Cost:**
  - **Voices vary:** speech synthesis voices differ by browser and system, and some have none (then lines are simply skipped). A recorded, radio-filtered voice pack would sound better but needs assets.
  - **Engine sound:** engines are a synth tone, not a recording. That's convincing at RTS distance, thinner up close.
  - **No positional audio:** none of the layers are panned left and right.
- **Related:** [ADR 0021](0021-weapon-feel.md) (gunfire), [ADR 0033](0033-settings-and-alerts.md) (settings, alerts).
