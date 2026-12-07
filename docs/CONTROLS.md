# Spearpoint — controls

Keyboard and mouse, a controller (Xbox or PlayStation layout through the Gamepad API), or touch. The HUD switches its hints and on-screen controls to whichever device you used last ([ADR 0019](adr/0019-input-abstraction.md)).

```mermaid
stateDiagram-v2
    [*] --> Command: Deploy
    Command --> Placing: click a Build menu item
    Placing --> Command: click to place / Esc / right-click
    Placing --> Placing: Shift+click places another
    Command --> ThirdPerson: double-click a unit / F / unit in the command card
    ThirdPerson --> FirstPerson: V
    FirstPerson --> ThirdPerson: V
    ThirdPerson --> ThirdPerson: Q / E another squadmate
    ThirdPerson --> Command: Tab, or squad wiped out
    FirstPerson --> Command: Tab, or squad wiped out
```

## Everywhere

| Key | Action |
|---|---|
| **P** | Pause or resume. Pausing opens the settings: look sensitivity for mouse, controller and touch, invert Y, shadows, render scale, volume, engines and ambience, voice announcements and keyboard bindings ([below](#rebinding-keys)). They're kept for next time; **Settings** on the start screen opens them too |
| **M** | Mute or unmute |

**Saving:** the pause panel (**P**) has three save slots: **Save** writes the match to a slot, **Load** goes back to it. The game also autosaves every 3 minutes. The start screen lists your saves, and **Continue** loads the most recent one ([ADR 0044](adr/0044-save-and-load.md)).

**Tutorial:** **Tutorial** on the start screen starts a guided match that teaches the controls for whichever device you use. **Leave** on its card goes back to the start screen ([ADR 0046](adr/0046-tutorial-mission.md)).

**Encyclopedia:** **Encyclopedia** on the start screen or in the pause panel, or the **?** in the command card's header for whatever is selected (the match pauses until you close it). Arrow keys or the d-pad: up and down through the entries, left and right through the tabs; Page Up and Page Down or the right stick scroll; **Esc**, **P**, **B** or **Start** close it ([ADR 0045](adr/0045-encyclopedia-from-config.md)).

### Rebinding keys

Every key in the tables below can be moved: open **Settings** (on the start screen, or press **P** in a match), scroll to **Keyboard**, click an action and press the new key. **Escape** cancels.

- **Physical keys:** bindings follow the key's position, so they work the same on QWERTY, AZERTY or Dvorak. The help line at the bottom of the screen always shows your keys.
- **Clashes swap:** if another action already uses that key in the same view, the two swap, and the panel says so. An action used only in the field and one used only in the command view can share a key.
- **Fixed keys:** Escape, Enter, F5, F11, F12 and 1–9 (army list and control groups) can't be bound. The arrow keys always move as well, whatever is bound.
- **Restore defaults** puts every key back. Controller buttons can be remapped too ([below](#rebinding-buttons)).

The tables show the default keys.

## Command view

| Input | Action |
|---|---|
| **W A S D** / arrow keys | Pan the camera |
| Middle mouse drag | Pan the camera |
| **Q / E** | Rotate the camera |
| Mouse wheel | Zoom (the view tilts toward top-down as you zoom out) |
| **Home** | Jump to your headquarters |
| **Space** | Jump to the latest alert (a structure under attack, a squad under fire, a unit ready…); press again for older ones. With no alerts in the last minute, centre on the selection (or your whole army) |
| Left-click a unit | Select its squad or vehicle |
| Left-click a structure | Select it and open its command card |
| Left-drag | Box-select (combat units first; harvesters only if the box holds nothing else) |
| **Shift** + click or drag | Add to or remove from the selection |
| Double-click a unit | Take control of it |
| **F** / **Tab** | Take control of the selected squad's leader (or your first squad) |
| **1–9** | Select control group N, or if you haven't made one, the Nth squad in the army list (the number shown beside it). Tap twice to centre on it; **Shift** adds to the selection |
| **Alt** + **1–9** (or **Ctrl** + **1–9**) | Save the selection as control group N. With nothing selected, clear group N. Groups keep their surviving squads, and the army list shows the group number in gold. Chrome keeps Ctrl + number for switching tabs, so use Alt there, or go full screen, where Ctrl works too |
| **H** | Halt the selected groups and clear their queued orders |
| **Esc** | Cancel placement, or clear the selection |
| Right-click ground | Move the selection there (replaces any queued orders) |
| **Shift** + right-click | Queue the order after the ones already given: move, attack-move (with Ctrl) or attack. Selected squads show the chain on the map, numbered, and the army list shows how many are queued |
| **Ctrl** + right-click | Attack-move: stop to fight enemy units met on the way. Rockets and cannons also stop for structures; rifles shoot structures in passing and keep moving |
| Right-click an enemy unit or structure | Attack it. Engineers capture the structure instead: below 50% health one engineer goes inside and it's yours; above that they wait beside it. They can't capture an HQ |
| Right-click a damaged structure or vehicle of yours (engineers selected) | Repair it, free |
| Right-click your APC (infantry selected) | The first squad on foot boards it. Select the APC or the riding squad for the **Unload** button; orders to a riding squad drive its APC |
| Right-click an ore field (harvesters selected) | Harvest from that field |
| Right-click ground (production structure selected) | Set the rally point |
| Minimap left-click | Move the camera there |
| Minimap right-click | Order the selection there, or set the rally point |

### Stances

Squads and combat vehicles have three stances, set with the buttons on the command card (they apply to every selected squad):

| Stance | What the squad does when it has no orders |
|---|---|
| **Defensive** (default) | Fights enemies that come within reach of its post (its weapon's range plus 12 m), chases them, and returns to its post once it's 28 m away or the enemy is gone |
| **Aggressive** | Chases any enemy it can see within 45 m, and doesn't return |
| **Hold fire** | Doesn't shoot at all unless you order it to attack something: for ambushes, or for slipping past a fight |

The post is wherever the squad last finished an order. Your own orders always come first, and the squad you control follows you, not its stance. AI squads don't use stances.

### Building

| Input | Action |
|---|---|
| Click a **Build** menu item | Start placing that structure (the ghost turns red where you can't build) |
| Left-click | Place it (credits are charged now; construction then takes the build time) |
| **Shift** + left-click | Place it and keep placing another |
| Right-click / **Esc** | Cancel placement |
| Command card buttons | Train, build, research, upgrade, sell (Sell asks for a second click within 3 s) |
| Click a queued item | Cancel it for a full refund |
| **Repair** (damaged structures) | Toggle repair: 2% of health per second for 0.25 credits per health point. It stops when full and pauses if you run out of credits. The button states the rate and the cost of a full repair; a green **+** marks structures being repaired (amber when paused) |

**Power.** The meter under your credits shows power used / supplied, red when you're short; short power runs every structure at half speed. Each build-menu button shows the power a structure adds (+) or uses (−), in red if building it would leave you short, and the card says how much you'd have to spare while you place it.

**Walls.** Choose **Wall**, click where it starts, then where it ends, or press at the start and drag to the end. The ghost shows every 2 m segment, red where one can't go, and the card counts segments and cost. **Shift** keeps building from the end. **Gate:** drop it on one of your walls and it replaces the segments under it; it opens for your units only.

When the ghost is red, the command card names the rule that fails. Besides cost, build radius, slope and overlaps, there are three rules:
- **"Too close: leave room for vehicles"**: structures need a 6 m gap so tanks can drive between them.
- **"Trees or rocks are in the way"**: you can't build on trees, rocks or sandbags.
- **"Would block a route your vehicles need"**: the spot would cut a building exit, a refinery dock or a nearby ore field off from your HQ. Walls skip this rule and warn you instead when they seal something in.

### Reading the battlefield

- **Amber chevrons** beside a health bar: that soldier is pinned by suppressing fire. It fires at half rate, moves at 60% speed and heads for cover. A squad reads **Pinned down** once half of it is pinned.
- **Sandbags** at the capture points and in the field are low cover: they stop movement but not sight. Rocks count as cover too; trees and buildings don't.

## Controlling a soldier

| Input | Action |
|---|---|
| Click the view | Capture the mouse (or hold any mouse button and drag to look) |
| **W A S D** | Move |
| **Shift** | Sprint (forward only) |
| Mouse | Aim |
| Left mouse | Fire. Rifle and LMG are automatic (hold); the marksman rifle and rocket fire once per click |
| Right mouse | Aim down sights: tighter spread, zoom, slower movement, sights line up (the marksman gets a scope) |
| **R** | Reload |
| **V** | Switch between first and third person |
| Mouse wheel | Third-person camera distance |
| **T** | Send your squad to the crosshair (they hold there) |
| **G** | Squad follows you or holds where you stand |
| **Q / E** | Jump to the previous or next soldier in the squad |
| **F** | Interact (the HUD says what F will do). Beside an empty APC: your squad boards and you drive. Driving an APC with passengers: they unload and you step out with them. As an engineer beside an enemy structure below 50% health: capture it |
| **1–9** | Jump to the leader of that group |
| **Tab** | Back to the command view |

Under heavy fire the screen edges darken. Your soldier isn't slowed, but it's a sign to get behind a rock or sandbag, where enemy fire hits 35% less often.

## Controlling a vehicle

| Input | Action |
|---|---|
| **W / S** | Accelerate forward or reverse (reverse is half speed) |
| **A / D** | Steer (tanks pivot on the spot; wheeled vehicles steer only while moving) |
| **Shift** | Boost (+20% forward speed) |
| Mouse | Aim the turret (it turns at a limited rate) |
| Left mouse | Fire once the turret has lined up |
| Right mouse | Zoom (the tank gets a gunner's sight) |
| **V** | Third person or the gunner's/driver's view |
| Mouse wheel | Third-person camera distance |
| **Tab** | Back to the command view (harvesters resume harvesting on their own) |

**Harvesters:** stop inside an ore field to mine, and stop on a refinery's dock to unload.

**Artillery:** the mouse turns the gun left and right, and looking up or down sets the range, from 35 m (down) to 150 m (up). A yellow ring and beacon mark where the shell will land, and the HUD shows the range. It fires only when stopped, one shell every 6.5 s.

**APC with passengers:** **F** unloads them and you step out with the squad.

## Controller

Standard mapping (Xbox names; PlayStation: A = ✕, B = ○, X = □, Y = △). Plug in or press any button and the HUD switches to controller hints. The tables show the default buttons.

### Rebinding buttons

Every button below can be moved ([ADR 0040](adr/0040-controller-remapping.md)): open **Settings** (press **Start** in a match) and scroll to **Controller**. Pick an action (click it, or move to it with the d-pad and press **A**), then press the new button. **Start** cancels.

- **Clashes swap:** if another action already uses that button in the same view, the two swap, and the panel says so. The command view and the field keep separate buttons, so A can still select in one and interact in the other.
- **Southpaw:** *Swap controller sticks* (under Controls) moves you with the right stick and looks or pans with the left. The stick clicks swap with them, so sprint stays on the stick you move with.
- **Fixed:** **Start** always pauses. While the settings panel is open, the d-pad, **A** and **B** always navigate it, so a bad binding can't lock you out.
- **Names:** a PlayStation controller shows ✕ ○ □ △, L1 and R2 everywhere; other controllers show Xbox names. The help line always shows your current buttons.
- **Restore defaults** puts every button and the sticks back.

### Command view

| Input | Action |
|---|---|
| Left stick | Move the cursor (pushing it against an edge pans) |
| Right stick | Pan the camera |
| D-pad up / down | Zoom in / out |
| D-pad left / right | Rotate the camera |
| **A** | Select what's under the cursor, or press the HUD button under it (Build menu, command card, army list, minimap) |
| Hold **A** and move | Box-select |
| **A** twice on a unit | Take control of it |
| **X** | Move, attack, harvest or set the rally point at the cursor (like right-click) |
| **RT** + **X** | Attack-move |
| **Y** | Take control of the selected group's leader |
| **LB / RB** (tap) | Previous / next squad (selects and centres, on release) |
| Hold **LB** + **X** | Queue the order after the current one (like Shift + right-click); add **RT** to queue an attack-move |
| Hold **RB** + d-pad | Save the selection as group 1–4 (up 1, right 2, down 3, left 4) |
| Hold **LB** + d-pad | Select group 1–4 (or the 1st–4th squad if you haven't saved that group); twice quickly centres on it |
| **LT** | Halt the selected groups |
| **B** | Cancel placement, or clear the selection |
| **Left stick click** | Jump to the latest alert, then older ones |
| **Start** | Pause and open the settings (d-pad moves between controls and changes them, **A** presses a button, **B** resumes) · **Back/View**: mute |

### In the field

| Input | Action |
|---|---|
| Left stick | Move (partial tilt walks slowly) or drive |
| Left stick click | Sprint (stays on until you stop) |
| Right stick | Look, or aim the turret. Look slows slightly over an enemy (light aim assist) |
| **RT** | Fire |
| **LT** | Aim down sights |
| **X** | Reload |
| **Y** | First or third person |
| **LB / RB** | Previous / next squadmate |
| D-pad up | Send your squad to the crosshair |
| D-pad down | Squad follows you or holds |
| **A** | Interact: board or unload an APC, or capture with an engineer (as F) |
| **B** | Back to the command view |

## Touch

Panels fold on small screens; tap a panel title (**Army**, **Build**) to open or close it. **Full screen** in the action bar hides the browser's own controls on phones.

### Command view

| Gesture | Action |
|---|---|
| Tap a unit or structure | Select it |
| Double-tap a unit | Take control of it |
| Tap the ground or an enemy (with a selection) | Move there, attack it, harvest, or set the rally point |
| Long-press the ground (with a selection) | Attack-move |
| Drag one finger | Pan |
| Pinch | Zoom |
| Twist two fingers | Rotate |
| **Box select** button, then drag | Box-select |
| **Attack-move** button, then tap | Attack-move to that point |
| **Queue** button | While it's lit, each order you tap joins the queue behind the current one; tap it again to go back to replacing orders |
| **1**–**4** buttons | Tap: select that group (or the 1st–4th squad); twice quickly centres on it. Long-press: save the selection as that group |
| **Take control**, **Halt**, **Clear**, **Home**, **Pause**, **Full screen** | As named. Pause opens the settings. Tap an alert's toast to jump to it |
| Build menu, then tap the map, then **Place here** | Build (drag or tap to move the ghost first; **Cancel** to stop) |

### In the field

| Control | Action |
|---|---|
| Left side of the screen | Virtual stick: move (push fully forward to sprint) |
| Drag on the right side | Look or aim |
| **Fire** | Fire (hold for automatic weapons) |
| **Aim** | Toggle aiming down sights |
| **Reload**, **View**, **‹ ›** (switch soldier), **Send squad**, **Follow / hold** | As named |
| **Capture / Board / Unload** | Appears when there's something to interact with (as F): capture with an engineer, board an empty APC, or unload the one you drive |
| **Command** | Back to the command view |

![Touch command view on a phone-sized screen](img/touch-command.jpg)
![Touch controls in the field](img/touch-field.jpg)
