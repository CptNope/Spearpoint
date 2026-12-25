# ADR 0062: A layout for phones

- **Status:** Accepted
- **Date:** 2026-12-25
- **Area:** HUD and input

## Context

The game has had touch controls since the first alphas, but their layout was the desktop one with smaller panels. Pictures at real phone sizes showed three problems:

- **The match opened in the mouse layout.** Touch mode only started when a finger touched the battlefield, so the tap on Deploy didn't count, and the first thing a player saw was panels on top of each other.
- **There wasn't room.** On a phone held sideways (844 × 390) the panels covered about two thirds of the battlefield. Held upright, the command card was 26 pixels wide.
- **Scrolling pressed buttons.** Panels act on `pointerdown`, because they're redrawn five times a second and a click can miss. With a finger, that's also how a scroll starts.

## Decision

- **The first touch anywhere sets up touch mode**, on the start screen too. A device whose only pointer is a finger starts in it.
- **A phone is a touch screen under 560 px high or 700 px wide.** `style.css` and `PHONE` in `input.js` share that rule. Bigger touch screens keep the panels as they were.
- **One strip along the top** holds credits, income, army size and power. Army and Build fold into two buttons and open over the field, one at a time. Choosing a building folds the menu away.
- **Six orders stay in view:** Box select, Attack-move, Take control, Halt, Pause and More. More opens Clear, Home, Full screen, Queue and the groups.
- **Held upright,** the strip takes the full width, the orders lie along the bottom, and the card and minimap sit above them.
- **A finger presses when it lifts, and only if it moved less than 12 px.** A mouse still presses at once.
- **`tests/phone_test.py`** checks four phone sizes for overlaps and for anything off the edge, with a squad selected, a structure selected, a building being placed, and in the field.

## Consequences

- **Good:** the battlefield is in view on a phone, both ways up, from the first moment.
- **Cost:** Clear, Home, Full screen, Queue and groups take one more tap on a phone.
- **Not covered:** the map editor is still for a mouse. The layout was checked in an emulated phone, not on a real one.
