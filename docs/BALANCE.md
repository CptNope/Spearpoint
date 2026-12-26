# Spearpoint — balance

How strong each unit is, what it costs, and how the economy pays for it. Every table between `gen` markers is **computed from `src/config.js`** by `node tools/gen-docs.mjs` ([ADR 0018](adr/0018-generated-stat-tables.md)), so it changes when the config does.

![Blue and red infantry trading tracer fire across open ground](img/firefight.jpg)

## How the numbers are computed

- **Hit chance** uses the AI formula from `sim.js` ([ADR 0016](adr/0016-asymmetric-combat.md)) at half range against a stationary target: accuracy × (1 − 0.45 × 0.5), × 1.25 against vehicles, × 1.8 against buildings, capped at 95%.
- **Sustained DPS** = damage × class multiplier × hit chance ÷ average seconds per shot, where the average includes the AI's ~10% fire-interval jitter and the reload spread across the magazine.
- **Squad DPS** adds up every soldier in the roster. Squad health includes the leader's +15%.
- **Time-to-kill** = target health ÷ attacker DPS. Everyone is assumed alive, in range and in line of sight the whole time, so real fights take longer.
- **No cover or suppression** is assumed. Against a soldier in cover, AI hit chance drops 35%. A pinned soldier fires half as often.
- **No research or levels** are included. Infantry weapons research adds 20% to infantry rows, and tower levels multiply tower rows by 1.4 / 1.9.

## Damage per second

<!-- gen:dps -->
| Attacker | Cost | DPS vs infantry | DPS vs vehicles | DPS vs buildings | DPS vs towers | Vehicle DPS per 1,000 credits |
|---|---:|---:|---:|---:|---:|---:|
| Rifle squad | 350 | 79.6 | 11.7 | 11 | 11 | 33.4 |
| AT team | 550 | 26 | 59.6 | 33 | 79.7 | 108.4 |
| Scout car | 450 | 21.8 | 17.6 | 8.4 | 8.4 | 39 |
| Battle tank | 1,000 | 25 | 44.6 | 64.2 | 64.2 | 44.6 |
| Gun tower L1 | 450 | 33.2 | 10.4 | 6 | 6 | 23.1 |
| Cannon tower L1 | 750 | 12.3 | 66.5 | 33.2 | 33.2 | 88.7 |
<!-- /gen:dps -->

## Time to kill

How long one attacker takes to destroy one target on its own. "—" means more than 10 minutes, which in practice means it can't.

<!-- gen:ttk -->
| Attacker ↓ / target → | Rifle squad | AT team | Scout car | Battle tank | Harvester | Gun tower | Cannon tower | Barracks | Headquarters |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Rifle squad | 8 s | 5 s | 33 s | 2m 00s | 1m 17s | 1m 21s | 2m 11s | 2m 43s | 6m 02s |
| AT team | 24 s | 17 s | 6 s | 23 s | 15 s | 11 s | 18 s | 55 s | 2m 01s |
| Scout car | 29 s | 20 s | 22 s | 1m 20s | 51 s | 1m 47s | 2m 52s | 3m 34s | 7m 55s |
| Battle tank | 25 s | 17 s | 9 s | 31 s | 20 s | 14 s | 23 s | 28 s | 1m 02s |
| Gun tower L1 | 19 s | 13 s | 37 s | 2m 15s | 1m 27s | 2m 31s | 4m 03s | 5m 01s | — |
| Cannon tower L1 | 51 s | 35 s | 6 s | 21 s | 14 s | 27 s | 44 s | 54 s | 2m 01s |
<!-- /gen:ttk -->

### What the tables say

```mermaid
flowchart LR
    RS[Rifle squad] -->|shreds| INF[Infantry]
    AT[AT team] -->|kills| VEH[Vehicles]
    AT -->|cracks| TWR[Guard towers]
    TK[Battle tank] -->|levels| BLD[Structures]
    TK -->|beats| INF
    GT[Gun tower] -->|denies| INF
    CT[Cannon tower] -->|denies| VEH
    RS -.->|weak vs| VEH
    VEH -.->|weak vs| AT
```

- **Rifle squads are the infantry answer and nothing else.** They take minutes to kill a tank and struggle against structures.
- **Gun towers stop infantry, and cannon towers stop vehicles**, which makes defending cheaper than attacking.
- **Tanks are the siege unit.** As of 0.2.2 they have the best building DPS per credit and outlast an AT team in a straight fight. Since v0.4 they repair at the factory, so a damaged tank comes back.
- **AT teams are the vehicle answer, and infantry's way into a defended base.** They're the most cost-effective vehicle killers and hit guard towers 2.5× as hard as other structures ([ADR 0064](adr/0064-at-teams-break-towers.md)). They're still slow against everything behind the towers.
- **Scout cars raid.** They kill a harvester in under a minute and run from everything else.

## Known balance problems

### Resolved in 0.2.2

| Problem | Change | Result (from the tables above) |
|---|---|---|
| The AT team outclassed the battle tank | Rocket interval 3.4 → 5 s, rocket vs buildings 1.3 → 0.6, AT team cost 450 → 550, tank cannon damage 165 → 230 | Tank building DPS per 1,000 credits is now 64 against the AT team's 60. The AT team takes 2m 01s to kill an HQ (was 40 s) but is still the most cost-effective vehicle killer, which is its job. |
| The scout car couldn't raid | Machine-gun damage 9 → 14, vs vehicles 0.25 → 0.45, vs infantry 1 → 0.7 | Kills a harvester in 51 s (was 2m 24s) without becoming an infantry shredder. |
| The AI never researched | Research steps (`res:`) added to `AI.buildOrder` | Both AIs finished all 4 research items by about 12:00 in every 0.2.2 soak run. |
| The AI built no tanks until about 12:00 | The barracks waited for tanks while the factory waited for build-order savings, a deadlock. The first two tanks now ignore the savings. | First tanks by about 6:00. |
| The map ran out of ore around minute 12–15 | Field size 10,000 → 14,000, regrowth 2 → 5/s per field | Mined credits keep rising through 40+ minute matches instead of flattening. |

### Resolved in v0.4: AI-vs-AI matches ran long

**Target:** 10–25 minutes of game time.

```mermaid
xychart-beta
    title "AI-vs-AI matches finishing in 10–25 minutes"
    x-axis ["Baseline", "Sieges+regroup", "Attack-move fix", "Path retry", "No trickle", "Final"]
    y-axis "% of matches on target" 0 --> 100
    bar [58, 67, 42, 58, 75, 94]
```

| Build | Matches | Median | Range | On target |
|---|---:|---:|---|---:|
| 0.2.2, rendered (old soak) | 4 | — | 36:15 to 45:21+ | 0 |
| 0.3.1, fast mode (baseline) | 12 | 21.4 min | 7:46 to 37:53 | 7 |
| v0.4 sieges (final) | 36 | 16.6 min | 11:52 to 39:00 | 34 |
| + working pathfinding, suppression, cover, symmetric map | 36 | 14.3 min | 10:09 to 21:45 | 36 |

**What the baseline showed:**
- Fast mode ([ADR 0023](adr/0023-fast-soak-runs.md)) made it possible to run dozens of matches. The 0.3.1 AI wasn't uniformly slow; it was erratic. Most matches ended around 20 minutes, but some were rushes and some dragged on for 35+.
- In every long match, one side was clearly winning but couldn't finish. Its waves reached the enemy base one squad at a time, and its broken squads sat at home.
- The four 0.2.2 runs all went long. That was probably partly an unlucky sample, and partly that v0.3 changed muzzle and line-of-sight heights.

**What fixed it ([ADR 0022](adr/0022-ai-siege.md)):**
- Waves gather at a rally point out of tower range and assault one objective together: its guard towers first, then the objective.
- Broken squads leave and regroup into full squads at home. Damaged vehicles repair at the factory.
- A wave that's worn down, or that stops making progress, pulls back instead of feeding the defence.
- Attack-move no longer halts rifle squads on buildings they can't hurt.
- Attack orders replan when a path fails, instead of freezing.
- Weapons, towers and the economy weren't changed.

The two remaining outliers (32:28 and 39:00) were an evenly matched game and a base with five upgraded towers. Neither was a deadlock.

### Re-measured after the navigation rebuild

**A caveat on everything above:** A* pathfinding had never worked since v0.2. The priority queue took its arguments in the wrong order, so every search failed and units walked straight at their goal ([ADR 0024](adr/0024-navigation-rebuild.md)). The siege pacing figures above were measured with that bug.

Fixing it changed the game more than any tuning had:
- **Tanks now reach their targets.** Early two-tank sieges started ending matches in 7–10 minutes. The first wave now waits until 5:00, the cannon tower comes earlier in the AI build order, and dominance launches wait until 10:00.
- **Suppression and cover** made towers stronger against infantry-only waves. An AI that never saved for a tank could fail for over an hour (one match ran 128 minutes). While it wants a tank, its barracks now keeps only 2 squads topped up.
- **A hidden economy stall:** a harvester could reach a spot a few metres short of its dock, fail the unload check, and loop forever. The planner now ends a path with a final approach to targets that are open but too tight.
- **The map was not mirrored**, despite the docs. Red's base sat 10 m higher. With working paths, red won 68% of matches. The map is now point-symmetric ([ADR 0026](adr/0026-fair-map.md)).
- **A 10% fire-rate handicap on red** is meant to go easier on a human. On a fair map it made blue win 71% of AI-vs-AI matches, so it now applies only when a human is playing.

Final result: 36 of 36 matches in 10–25 minutes (median 14.3, 10:09 to 21:45), blue 17 and red 19.

**Note:** a human player attacks far more decisively than the scripted AI, so player-vs-AI matches are probably shorter. That's unmeasured; the [release checklist](TESTING.md#manual-checklist-before-a-release) asks for the time of a real match.

## Harvester income

Credits per minute for one harvester as a function of how far the field is from the refinery dock. This is a **theoretical upper bound**: it assumes an average speed of 85% of top speed, about 2 s of manoeuvring per trip, and no waiting at the dock. In AI-vs-AI matches, real income ran at roughly 40–60% of these figures because of path detours and harvesters queueing at shared docks.

<!-- gen:harvest -->
| One-way distance to the field | Credits per minute per harvester | Minutes to pay back a harvester |
|---|---:|---:|
| 20 m | 952 | 0.8 |
| 40 m | 656 | 1.2 |
| 80 m | 404 | 2 |
| 120 m | 292 | 2.7 |
| 180 m | 206 | 3.9 |
<!-- /gen:harvest -->

**Takeaways**
- Even at half the theoretical rate, a home-field harvester pays for itself in about 2–3 minutes, so a second harvester per refinery is almost always right.
- Income falls steeply with distance: a 120 m trip earns about 30% of a 20 m trip. An **expansion refinery** beats sending harvesters to a far field.
- Holding all three capture points pays a flat **360 credits per minute**, about one harvester on a long route, and it can't be raided.

## Balance test procedure

1. Change numbers in `src/config.js` only.
2. Run `node tools/gen-docs.mjs` and read the diff in this file. Do the DPS and time-to-kill changes match what you intended?
3. Run the AI-vs-AI soak test (`python3 tests/ai_vs_ai.py`, see [TESTING.md](TESTING.md)) at least three times. Look for:
   - every match finishing within 25 minutes of game time. That's the design target; the test only fails on errors or no finish within 60 minutes, and longer matches print a warning. As of 0.2.2 this target isn't met (see above).
   - both sides building tanks by about 8 minutes
   - neither side's mined credits stalling for more than 3 minutes
4. Note the result in the log below and in the CHANGELOG.

## Balance log

| Date | Change | Why | AI-vs-AI result |
|---|---|---|---|
| 2026-12-03 | Harvest rate 32 → 42, load 260 → 300, unload 1.6 → 1.2 s, field 7,000 → 10,000 | Income flattened after about 7 minutes; matches never ended | Match finished at 15:20 game time; both sides built tanks |
| 2026-12-03 | Harvesters skip fields under 400 ore | They kept mining the regrowth trickle of empty fields | Mined credits kept rising all match |
| 2026-12-03 | Refineries allowed beside any ore field | No side could expand, so economies stalled | Both sides built a second refinery by about 6 minutes |
| 2026-12-03 | AI saves up for build-order items; infantry squads capped at 7 + waves sent | AI spent everything on infantry and never built tanks | Tanks by 4–5 minutes, factory upgraded by about 2 minutes |
| 2026-12-03 | (no change: reference soak run during the docs pass) | Baseline for the next balance pass | Red won at 33:04. Neither side researched anything, and red ended with 76 infantry. Pacing is inconsistent: see known issues #15 and #16 in the roadmap. |
| 2026-12-04 | AT team, tank and scout changes; research in the build order; tank priority with an infantry cap of 7 + up to 3 | Imbalance and no research (0.2.2) | Run 1: red won at 36:15, all research done by 12:24, but no tanks before about 12:00 (deadlock) |
| 2026-12-04 | First two tanks ignore build-order savings | Tank/saving deadlock | Run 2: red won at 37:33, tanks by 6:00, but income flattened after about 12 minutes |
| 2026-12-04 | Ore field 10,000 → 14,000, regrowth 2 → 5/s | The map was being mined out | Run 3: blue won at 41:06, mined credits rising all match, research done by 12:00 |
| 2026-12-04 | Player hitboxes match the new soldier model (chest sphere 0.5 → 0.33 m, head 0.27 → 0.17 m, new hips sphere); marksman rifle, rocket and tank cannon become semi-automatic | v0.3 models and shooting feel | Player shots are harder to land and reward aim; AI fire is unchanged (ADR 0016). Not soak-relevant |
| 2026-12-04 | (reverted) Waves target production, tanks count double, 3 extra towers, 90 s waves | Try to break defensive stalls | Run 4: no finish by 45:21. Reverted; pacing moved to v0.4 AI work |
| 2026-12-04 | (no change: fast-mode baseline of the 0.3.1 AI) | Measure before changing anything | 12 matches: median 21.4 min, 7:46–37:53, 7 on target, wins 6–6 |
| 2026-12-04 | Sieges: rally, gather, assault guards then objective, retreat under 30% | Waves trickled into towers | Stopped after 7 matches: 3 on target, one at 107:33, and one hung for 600+ minutes (a siege never ended, and broken squads filled the population cap) |
| 2026-12-04 | Regroup broken squads; call off sieges after 60 s without progress | The hang above | 12 matches: 8 on target, median 20.7, max 34:12. Stuck sieges had every squad 70+ m from the target |
| 2026-12-04 | Attack-move halts only for worthwhile targets; defenders killed count as siege progress | Rifles stopped to plink at buildings | 12 matches: 5 on target, max 54:58. Counting defenders kept doomed sieges alive (reverted next) |
| 2026-12-04 | Attack orders replan 3 s after a failed path | Tanks froze with orders they couldn't path to | 12 matches: 7 on target, max 74:10. Reinforcements were walking into the defence one squad at a time |
| 2026-12-04 | Reinforcements join only while gathering; waves pull back below 35% power; progress = target damaged or wave closer | The trickle above | 12 matches: 9 on target, median 17.0, one 107:55 (40 small tankless waves from a dominant side) |
| 2026-12-04 | Vehicle repair at the factory; vehicles rejoin at 75%; gather time scales with distance; dominant launches wait for 60% of the army | Damaged tanks never came back; assaults started before the wave arrived | 36 matches: 34 on target, median 16.6, 11:52 to 39:00; blue won 17, red 19 |
| 2026-12-04 | A* fixed and navigation rebuilt (clearance grid, size classes) | Units got stuck: no path search had ever succeeded | 36 matches: 28 on target, 6 under 10 min (tank rushes now arrive) |
| 2026-12-04 | First wave 3:20 → 5:00; cannon tower right after the factory upgrade; dominance launches from 7:00 | Early two-tank sieges | 36 matches: 35 on target, median 16.6 |
| 2026-12-04 | Suppression and cover | v0.4 roadmap | 36 matches: 30 on target, one at 128 min (tankless infantry waves pinned by towers) |
| 2026-12-04 | The barracks keeps 2 squads (not 3) while saving for a tank; dominance launches from 10:00 | The 128-minute match | 36 matches: 31 on target (moving dominance from 7:00 to 10:00 traded early finishes for late ones) |
| 2026-12-04 | Final approach to tight targets; unload timeout | A harvester could loop a few metres short of its dock | 36 matches: 36 on target, but blue won only 11, and 19 of 60 overall |
| 2026-12-04 | Point-symmetric terrain and scenery | Red's base sat 10 m higher | 48 matches: 45 on target, but blue now won 34 (red's fire-rate handicap) |
| 2026-12-04 | Red's 10% fire handicap applies only against a human | AI-vs-AI comparisons should be between equals | 48 matches: 44 on target, blue 25 |
| 2026-12-04 | Stuck units pause and replan instead of dropping their order | Rare give-ups in the navigation benchmark | 36 matches: 36 on target, median 14.3, blue 17 |
| 2026-12-05 | AI scouting: plans only with spotted structures; scout first | v0.4 roadmap; the AI knew your base | 12 matches: 12 on target, median 16.4. Both sides found the enemy base at about 80 s |
| 2026-12-05 | AI flanking: 40% of waves with 4+ squads split into two prongs | v0.4 roadmap | 36 matches: 34 on target, median 16.4; 21 of 75 launches split |
| 2026-12-05 | Structure repair (2%/s, 0.25 credits per health point); the AI repairs away from fighting | v0.4 roadmap | 96 matches: 92 on target, median 16.3, 9:45–30:20; blue 55, red 41 (within chance; batches of 12 ranged 4–11) |
| 2026-12-05 | Power grid (HQ +50, plants +60; structures draw 10–25; half speed when short); engineer team; the AI builds plants ahead of need and keeps one engineer team | v0.5 roadmap (ADR 0029) | 48 matches: 45 on target, median 16.9, 8:12–28:36; blue 27, red 21. Two under 10 min, each after one side lost an early fight; neither was short of power |
| 2026-12-05 | AI engineers follow sieges and capture the objective (the wave holds fire on it); walls and gates; per-team nav maps | v0.5 roadmap (ADR 0030) | First 24 matches: 20 on target, 3 over 25 min, two of them after a capture stalled the siege on the AI's own new structure (bug). After the fix, 24 matches: 23 on target, median 16.4, 11:18–31:30; blue 13, red 11; 10 captures in 6 matches |
| 2026-12-05 | APC (650 credits, carries one squad); the AI uses one as its engineers' taxi | v0.5 roadmap (ADR 0031) | 48 matches in two batches: 45 on target, medians 15.7 and 16.9, 9:54–25:36; blue 8/24 then 15/24 (23/48, noise); 21 APC drops and 16 captures across both AIs |
| 2026-12-05 | Grid fog of war (sight: infantry and vehicles 60 m, scout 95, artillery 40, structures 45 and towers 65 past their edge); artillery (howitzer 35–150 m, 210 damage, ×1 infantry, ×0.75 vehicles); AI up to 2 | v0.5 roadmap (ADR 0032) | Two batches: 21 and 20 of 24 on target, 6 of 48 over 25 min (longest 39:43); blue 11 and 8 |
| 2026-12-05 | Control batch with AI artillery off | Find what made games longer | 23 of 24 on target, none over 25 min; blue 10. Artillery at home shells every incoming wave, so it favoured defence |
| 2026-12-05 | Howitzer ×0.55 against infantry and ×0.6 against vehicles (structures unchanged), AI keeps 1 | Artillery breaks structures, not waves | 22 of 24 on target, median 18.5, 13:30–35:54; blue 8. Since the fog change blue has won 37 of 96 (39%); the grid is mirror-symmetric (400 of 400 mirrored points agree), so it's recorded to watch, not explained |
| 2026-12-05 | (no change: the first soak on the fixed 30 Hz tick, ADR 0037) | Re-measure after the timestep change | 16 of 24 on target, median 21.6, 8 over 25 min (max 52:52). First waves came at a median of 12 minutes instead of 6 |
| 2026-12-05 | Tried: rifle, gunner, MG, SMG and tower MG fire intervals scaled to their old 50 ms soak rates | Fire rates hold exactly at 30 Hz, which suspected faster killing | 17 of 24 on target, median 20.2, max 46:40. Not the cause; reverted |
| 2026-12-05 | Fix: a harvester reaching the ore still rolling no longer reads as "not mining" and drives home with a partial load | Harvesters were unloading about 50 instead of 300; income fell by almost half | 24 of 24 on target, median 15.3, 12:00–23:00, blue 11 and red 13. Fire rates stay at their listed values |
| 2026-12-06 | AI personalities, first drafts: Turtle (towers first), Rusher (second barracks first), Tech (armour research first) | v0.7 (ADR 0038) | Red's wins: Turtle 6 of 12 against Balanced; Rusher 11 of 12; Tech 9 of 12. Turtle lost all 24 against Rusher and Tech: tower spending loses |
| 2026-12-06 | Every plan keeps some towers; the Turtle upgrades them instead of adding more; the Rusher's second barracks and barracks upgrade come later | Even the matchups without touching game balance | Red's wins: Turtle 6 of 11, Tech 5 of 10, Rusher 10 of 16 against Balanced; Rusher 4 of 10 against Turtle. Balanced v Balanced: 12 of 12 on target, median 15.4 |
| 2026-12-06 | Difficulty: Easy, Hard, Brutal (red) against Normal | Check that difficulty orders | Red's wins: Easy 1, Hard 12, Brutal 11 of 12. Brutal median 9.8 |
| 2026-12-06 | New maps: River crossing (three fords) and Mountain pass (three passes), AI unchanged | v0.7 (ADR 0039) | River: 11 of 12 on target, median 17.6, blue 5. Pass: 10 of 12, median 19.7, max 28:24, blue 5. Chokepoints lengthen games; the long ones were decided in the passes |
| 2026-12-06 | Terrain blocks sight (ADR 0041), no tuning | Fog and fire should agree | Valley 10 of 12 on target (median 16.2, max 36:00); River 12 of 12 (15.3); Pass 7 of 12 (19.7, max 39:12): waves trickled through the narrow passes and lost piecemeal |
| 2026-12-06 | Pass map: central pass about 14 → 20 m, flank passes about 30 → 36 m | Let waves arrive together | Pass 10 of 12 on target, median 15.5, one 49:37 siege grind (blue built 5 towers and stopped attacking). All maps: 32 of 36 |
| 2026-12-06 | 1v2, enemies' ore at full value | v0.7 (ADR 0042); one Normal AI against two | Enemies won 12 of 12, median 7.0. Two Easy enemies: 12 of 12, median 8.6 |
| 2026-12-06 | 1v2: each enemy's ore worth 70% | Two bases double the economy | 12 of 12, median 10.6 (like 1v1 Brutal) |
| 2026-12-06 | River reworked: B on an island reached by two bridges, A and C on dry gravel fords (ADR 0043) | Points stood in the water; bridges add a chokepoint | River 11 of 12 on target, median 18.1 (was 15.3), blue 4. 1v2 on the river: enemies 6 of 6. B changes hands in traced matches |
| 2026-12-06 | 1v2: each enemy's ore worth 55% (`VS_INCOME`) | Aim near 1v1 Hard | Valley 11 of 12, median 14.1; River 4 of 6; Pass 3 of 6. 1v1 unchanged: 12 of 12 on target, median 16.7 |
| 2026-12-06 | Cannon tower ×2.6 against vehicles (was ×1.1), 1,450 health (was 1,300) | #56: a tank (1,000) beat a cannon tower (750) in every staged duel, with 130–940 health left | Duels on 8 seeds: one tank loses 8 of 8, two tanks win 8 of 8, infantry duels unchanged. Soak: Valley 12 of 12 on target (median 17.6), River 11 of 12 (20.4), Pass 9 of 12 (17.1); 32 of 36, as before. A first try with more health (1,700, ×2.2) made infantry waves grind against level-2 cannon towers (one 39:48), so the gain went into damage against vehicles instead |
| 2026-12-06 | 1v2: allied commanders share a target, join a gathering attack early with a smaller wave, and go in together (ADR 0047) | #61: joint attacks happened only by chance | Valley 1v2: joint attacks 41% → 85%, blue lost 7 of 12 before and after, median 19.7 → 20.7, longest 37.7 → 27.8. River 95% joint (blue lost 6 of 8), Pass 97% (5 of 8). 1v1 unaffected (no allies) |
| 2026-12-06 | (no change: personalities re-measured against Balanced after the cannon-tower change) | Baseline for ADR 0048 | Red's wins: Turtle 5 of 12, Rusher 10 of 12, Tech 5 of 12 |
| 2026-12-06 | Turtle walls in; Rusher rides a squad in by APC; Tech keeps two artillery and a spotter car (ADR 0048) | #45, #48, #50 | Red's wins against Balanced: Turtle 17 of 24 (walled in 22), Rusher 18 of 24 (56 drops), Tech 7 of 12 (35 shells a match, was 9). Turtle v Rusher 7 of 24, Tech v Rusher 4 of 12. Tried and reverted, no effect: Rusher waves every 90 s, first at 5:00, 7 squads (18 of 24); Turtle's wall later and no early gun-tower upgrade (17 of 24). The Rusher's lead is #63 |
| 2026-12-07 | Saving for a tank no longer stops the barracks at two squads: it keeps three and trains with a tank's price beyond its savings | #63: at 10:00 Balanced had about 16 infantry to the Rusher's 30–37, with one or two tanks each | Red's wins against Balanced: Turtle 6 of 12 (was 17 of 24), Tech 5 of 12 (was 7 of 12), Rusher 20 of 24 (unchanged: not the cause for it). Balanced mirror 9 of 12 (noise) |
| 2026-12-07 | Rusher's build order: second refinery after the cannon tower, barracks upgrade and armory (was third) | The Rusher had 4 harvesters by 6:00 to Balanced's 2: a rush that also out-earned everyone | Refinery after the barracks upgrade: Rusher 16 of 24 against Balanced; after the armory too: 12 of 24. Then Turtle v Rusher 15 of 24, Tech v Rusher 6 of 12, Turtle v Tech 8 of 12. Balanced mirror 10 of 12 on target (median 15.5, one 41:00 finish); across the round 157 of 168 matches on target. 1v2 Valley: blue lost 8 of 12 (was 7), median 14.1, 89% joint attacks |
| 2026-12-07 | Movement (ADR 0049); the Rusher's APC lets its squad out before a known tower's range or below 60% health (was 22 m from the target or 40%); the Turtle retries its wall when troops stand on the gate spot | APCs died between AI thinks to cannon towers and never dropped; a gate spot briefly occupied made the Turtle give up its wall for good | Rusher v Balanced 4 of 12 (14 drops; was 12 of 24, within noise for 12). All maps, Balanced mirror: 27 of 36 on target, the same as main before this change (#64) |
| 2026-12-08 | River: A and C moved off the fords onto dry bank, one on each side's bank (−110, 46 and 110, −46) | They looked like they were in the river | River, Balanced mirror: 10 of 12 on target, median 16.2 (main before: 6 of 12, 21.9) |
| 2026-12-08 | (no change: #64 re-measured on 1.0.0-alpha.12) | Check whether the River's point move fixed the pacing | 36 matches: 31 on target (River 10, Valley 10, Pass 11 of 12), medians 19.1 / 17.9 / 18.0. The AI log now says what each wave razed: 55–60% of waves break without destroying a structure, about 30% take one |
| 2026-12-08 | The AI scouts the enemies' start positions first on every map (#41) | Players' maps needn't be mirrored | 36 matches: 30 on target (River 10, Valley 12, Pass 8 of 12). But 5-minute mining fell about 4% (48 sides a version: second harvester delivering by 5:00 in 15 against 22): a different opening reshuffles harvester timing. Narrowed in the next row |
| 2026-12-08 | (reverted) Raiders with every point taken, or worn down, rejoin the army (#9) | They stood at their last point all match | 36 matches: 27 on target, 9 over 25 minutes, the longest 61:36. Unheld points change hands, which seems to keep the losing side's income up. Kept as they were |
| 2026-12-08 | Only where the mirror guess is wrong: a player's map that isn't mirrored, or 1v2 | Keep the shipped 1v1 matches as they were | Shipped 1v1 identical tick for tick (5-minute mining matches the old code on seeds 1–8). Valley 1v2, 12 matches: joint attacks 85%, blue lost 7, median 20.7, longest 27.1 (before: 85%, 7, 20.7, 27.8) |
| 2026-12-09 | Woods block sight (#59): a ray loses 55% × crown cover per cell crossed, and cells are hidden below 30%; eyes 9 m or more above the canopy see over it | You could see into a wood you couldn't shoot into | 36 matches: 30 on target (River 9, Valley 10, Pass 11 of 12), medians 18.3 / 19.3 / 20.4 (were 19.1 / 17.9 / 18.0). Within noise of 31 |
| 2026-12-09 | APC firing ports (#47): up to 4 passengers with small arms fire at 60% accuracy and can't be hit | Riders sat idle | With woods: 29 of 36 on target (River 9, Valley 8, Pass 12 of 12), longest 36:42. Within noise |
| 2026-12-25 | (no change: 1.0.0-alpha.20 re-measured, seeds 1–24 on each map) | Do matches run too long? | 72 matches: 62 on target (Valley 22, River 20, Pass 20 of 24), median 17.6, longest 34:06; blue 42, of which 19 of 36 on the fresh seeds |
| 2026-12-25 | AT rockets ×1.5 against guard towers (were ×0.6), other structures unchanged (ADR 0064) | Infantry had no way into a defended base | Duels on 3 seeds: either tower beats one AT team and loses to two. Seeds 1–12: 27 of 36 on target (31 before), median 18.4, longest 40:36, blue 23. With more AT teams for the side ahead, seeds 13–24: 29 of 36 (31 before), median 17.4. Within noise, but if anything a little longer, not shorter |
| 2026-12-25 | (reverted) Seven AI and rocket changes to shorten long matches | The winner's infantry stalls in front of towers | No gain that held on fresh seeds; three artillery for the side ahead was clearly worse (27 of 36, one unfinished at 60 min). The table is in ADR 0064 |
