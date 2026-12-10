# ADR 0031: An APC carries one squad, whose soldiers leave the field while they ride

- **Status:** Accepted · Amended in 1.0.0-alpha.14 (#47): passengers fire small arms from up to `TRANSPORT.ports` (4) firing ports at `portAcc` (60%) accuracy and can't be shot while aboard; rocket soldiers don't fire
- **Date:** 2026-12-05
- **Area:** Game

## Context

- **Roadmap:** the v0.5 item was "APC: carries one squad. A possessed squad leader can mount and dismount with F."
- **Passengers must disappear from the world:** while riding they must not be shot, pushed, counted on capture points, seen by the spotting code or path-planned. Almost every system iterates `G.units`.
- **The AI's engineers were dying on the way in:** since ADR 0030 they walked to siege objectives under tower fire, which is why most capture attempts failed.

## Decision

- **The APC:** a factory vehicle with no upgrade requirement: 650 credits, 1,000 health, 8 m/s and a machine gun. It carries one infantry squad of any kind.
- **Riding takes soldiers out of `G.units`:**
  - **Boarding:** `board(sq, apc)` removes the squad's soldiers from `G.units` and hides their models. The squad stays in `G.squads` with `sq.inApc` set; the APC holds `apc.cargo`.
  - **Effect:** every per-unit system (targeting, collision, spotting, capture points, AI scans) ignores passengers without a check in each loop. Squad-level code that would act on a hidden squad skips it: stances, engineers and the waypoint overlay.
  - **What still counts:** population counts passengers through their APC. Passengers' positions follow the APC, so centring on a riding squad finds it.
  - **Unloading:** `unload(apc)` puts the soldiers back into `G.units`, spread across the ramp behind the APC (beside it if that's blocked).
- **Destroyed APC:** passengers bail out, each losing 24–56% of their health. Some may die. They're hurt, but a destroyed APC isn't a whole-squad loss.
- **Giving orders:**
  - **Boarding:** right-click your APC with infantry selected and the first squad on foot boards. A board order walks the leader to the APC, even a moving one, and retries if its path ends just short. `transportTick` puts the squad aboard outside the per-unit loops, since boarding edits `G.units`.
  - **Riding squads:** orders you give a riding squad go to its APC.
  - **Unloading:** selecting the APC or the riding squad shows an Unload button.
- **F is the interact key** (ADR 0030):
  - **On foot:** beside an empty APC, F boards your squad and you take the wheel.
  - **Driving:** F unloads the passengers and puts you back in the squad leader's boots.
  - **Engineers:** an engineer's capture wins over boarding when both are possible.
  - **On screen:** the HUD and the touch button say which action F will do.
- **AI:** one APC, once it has an engineer team, used only as their taxi and never in a wave. On a siege the engineers board while far from the objective. The APC waits at the rally and drives to the objective once it's below 75%. It unloads them within 12 m of the objective's edge, where they capture under the wave's held fire (ADR 0030). With no siege it brings them home.

## Consequences

- **Good:**
  - Engineers arrive alive.
  - AT teams can be ferried past a tower line, and capture points can be grabbed fast.
  - Possessing a squad leader and driving the whole squad in is the "drop in and play" fantasy the game is built around.
- **Measured:**
  - **Pacing:** 48 AI-vs-AI matches, 45 in 10–25 min (medians 15.7 and 16.9 across the two batches).
  - **Wins:** blue won 23 of 48. A first batch of 8/24 recovered to 15/24, so it was noise.
  - **AI use:** both AIs used their APC about equally, with 21 drops and 16 captures in all.
- **Cost:**
  - **Hidden passengers:** code that walks `sq.units` must remember that a squad's soldiers may be absent from `G.units`. `possess()` redirects to the APC when asked for a riding soldier.
  - **Can't fire from inside:** passengers have no firing ports. That's simple and readable, but an APC can't be a mobile bunker.
  - **One squad per APC:** right-click boarding picks the first selected squad on foot and leaves the rest where they are.
- **Related:** ADR 0004 (squads), ADR 0029 and 0030 (engineers, the interact key).
