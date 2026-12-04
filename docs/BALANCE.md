# Spearpoint — balance

How strong each unit is, what it costs, and how the economy pays for it. Every table between `gen` markers is **computed from `src/config.js`** by `node tools/gen-docs.mjs` ([ADR 0018](adr/0018-generated-stat-tables.md)), so it changes when the config does.

![Blue and red infantry trading tracer fire across open ground](img/firefight.jpg)

## How the numbers are computed

- **Hit chance** uses the AI formula from `sim.js` ([ADR 0016](adr/0016-asymmetric-combat.md)) at half range against a stationary target: accuracy × (1 − 0.45 × 0.5), × 1.25 against vehicles, × 1.8 against buildings, capped at 95%.
- **Sustained DPS** = damage × class multiplier × hit chance ÷ average seconds per shot, where the average includes the AI's ~10% fire-interval jitter and the reload spread across the magazine.
- **Squad DPS** adds up every soldier in the roster. Squad health includes the leader's +15%.
- **Time-to-kill** = target health ÷ attacker DPS. Everyone is assumed alive, in range and in line of sight the whole time, so real fights take longer.
- **No research or levels** are included. Infantry weapons research adds 20% to infantry rows, and tower levels multiply tower rows by 1.4 / 1.9.

## Damage per second

<!-- gen:dps -->
| Attacker | Cost | DPS vs infantry | DPS vs vehicles | DPS vs buildings | Vehicle DPS per 1,000 credits |
|---|---:|---:|---:|---:|---:|
| Rifle squad | 350 | 79.6 | 11.7 | 11 | 33.4 |
| AT team | 550 | 26 | 59.6 | 33 | 108.4 |
| Scout car | 450 | 21.8 | 17.6 | 8.4 | 39 |
| Battle tank | 1,000 | 25 | 44.6 | 64.2 | 44.6 |
| Gun tower L1 | 450 | 33.2 | 10.4 | 6 | 23.1 |
| Cannon tower L1 | 750 | 12.3 | 28.2 | 33.2 | 37.5 |
<!-- /gen:dps -->

## Time to kill

How long one attacker takes to destroy one target on its own. "—" means more than 10 minutes, which in practice means it can't.

<!-- gen:ttk -->
| Attacker ↓ / target → | Rifle squad | AT team | Scout car | Battle tank | Harvester | Gun tower | Barracks | Headquarters |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rifle squad | 8 s | 5 s | 33 s | 2m 00s | 1m 17s | 1m 21s | 2m 43s | 6m 02s |
| AT team | 24 s | 17 s | 6 s | 23 s | 15 s | 27 s | 55 s | 2m 01s |
| Scout car | 29 s | 20 s | 22 s | 1m 20s | 51 s | 1m 47s | 3m 34s | 7m 55s |
| Battle tank | 25 s | 17 s | 9 s | 31 s | 20 s | 14 s | 28 s | 1m 02s |
| Gun tower L1 | 19 s | 13 s | 37 s | 2m 15s | 1m 27s | 2m 31s | 5m 01s | — |
| Cannon tower L1 | 51 s | 35 s | 13 s | 50 s | 32 s | 27 s | 54 s | 2m 01s |
<!-- /gen:ttk -->

### What the tables say

```mermaid
flowchart LR
    RS[Rifle squad] -->|shreds| INF[Infantry]
    AT[AT team] -->|kills| VEH[Vehicles]
    AT -->|cracks| BLD[Structures]
    TK[Battle tank] -->|levels| BLD
    TK -->|beats| INF
    GT[Gun tower] -->|denies| INF
    CT[Cannon tower] -->|denies| VEH
    RS -.->|weak vs| VEH
    VEH -.->|weak vs| AT
```

- **Rifle squads are the infantry answer and nothing else.** They take minutes to kill a tank and struggle against structures.
- **Gun towers stop infantry, and cannon towers stop vehicles**, which makes defending cheaper than attacking.
- **Tanks are the siege unit.** As of 0.2.2 they have the best building DPS per credit and outlast an AT team in a straight fight.
- **AT teams are the vehicle answer.** They're the most cost-effective vehicle killers, but they're slow against structures.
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

### Still open: AI-vs-AI matches run long

**Target:** 10–25 minutes. **Measured in 0.2.2:** 36:15, 37:33, 41:06, and 45:21+ with no finish. Pacing was not fixed by tuning numbers.

**Diagnosis (from the soak logs):** with two identical AIs, defence beats attack. Waves of 3–8 groups walk into upgraded gun and cannon towers one after another, the defender's barracks keeps sending fresh squads into the fight next to its own towers, and neither side ever gathers enough at once to break a base. Retargeting waves at production buildings, counting tanks double and capping late towers (run 4) made it worse in that sample, so those changes were reverted.

**Likely fixes (v0.4 AI work, not more number tuning):**
1. Waves gather at a forward rally point and attack together, rather than streaming in.
2. Squads under 30% strength retreat and regroup instead of feeding the defence.
3. Tanks lead sieges and stay out of cannon-tower range until infantry has cleared gun towers.
4. If those aren't enough: tower upkeep, or weaker level-2 towers.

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
