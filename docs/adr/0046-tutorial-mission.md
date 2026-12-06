# ADR 0046: A guided tutorial match

- **Status:** Accepted
- **Date:** 2026-12-06
- **Area:** UI, Gameplay
- **Builds on:** [ADR 0045](0045-encyclopedia-from-config.md) (the encyclopedia)

## Context

The last v1.0 coding item is a tutorial. Spearpoint asks a new player to learn a lot at once: an RTS command view, building, power, squads, capture points, and taking control of a unit in first or third person. The start screen lists controls, but nothing walks a player through a match.

There were two ways to do it:

- **Separate drills:** short scenarios for camera, building, combat and so on. They're thorough, but each one needs its own staged scene, and they don't show how the pieces join up.
- **One guided match:** a normal Valley match with a checklist that advances as the player does each thing. It uses the real game throughout, so what's learned carries straight over.

## Decision

### The mission

A guided match on the Valley, 1v1, standard credits. It starts from a **Tutorial** button on the start screen (`?tutorial=1`) and skips the start screen.

- **A passive enemy:** the enemy commander doesn't play: no building, no waves. The player can't lose.
- **The fight:** an enemy AT team holds point C, which starts as enemy-held. Rocket soldiers are weak against infantry, so two rifle squads win comfortably.

### Ten steps

| Step | Done when |
|---|---|
| 1. Look around | The view has panned, rotated or zoomed |
| 2. Select Alpha | Alpha is selected |
| 3. Send Alpha to point B | Alpha has an order near B, or is there |
| 4. Build a power plant | One is placed |
| 5. Train a second squad | A rifle squad is queued or trained |
| 6. Take point B | B is yours |
| 7. Take control of a soldier | You're in third or first person |
| 8. Back to command | You're back in the command view |
| 9. Clear point C | The enemy AT team is gone |
| 10. Take point C | C is yours |

- **Steps check the state, not the input:** a step is done however the player did it, and anything already done (B captured early, say) passes as soon as its step comes up.
- **A finished step** shows a tick for 1.4 s before the next one.

### The step card

- **Where:** a card under the score bar shows the step number, the title and what to do.
- **Per device:** the instructions are written for keyboard and mouse, controller or touch, and follow whichever was used last. Keys and buttons are shown as bound, so a rebound key shows correctly.
- **More about this:** opens the step's encyclopedia entry, paused until it's closed.
- **Leave:** goes back to the start screen.
- **The objective marker:** steps with a place to go mark it with a pulsing gold ring on the ground and on the minimap (`G.objective`).
- **Toasts** move below the card while the tutorial runs.

### What's off

- **Saving and autosave:** a save doesn't record the tutorial's progress.
- **The start-of-match selection and toast:** selecting Alpha is step 2.

### Finishing

When the last step is done, a **Tutorial complete** screen sums up how a real skirmish plays out. **Play a skirmish** goes to the start screen with the remembered setup.

### Reads, never writes

The tutorial only reads the game's state. It changes the match only at the start, by placing the enemy AT team and setting C's owner, and it doesn't run the enemy commander. The simulation code is untouched.

## Consequences

- **Built on the real game:** the tutorial follows the real controls, HUD and rules, so it can't teach a different game from the one that's played.
- **Rule changes can break steps:** if a rule a step depends on changes (how points are captured, say), the step's check or text has to change too. `tests/tutorial_test.py` plays it through to catch that.
- **Not covered:** the economy beyond the power plant, upgrades, vehicles, research and engineers. The encyclopedia and the finish screen point to them; more lessons could follow as optional steps.
