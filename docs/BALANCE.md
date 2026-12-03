# Spearpoint — balance

How strong each unit is, what it costs, and how the economy pays for it. Every table between `gen` markers is **computed from `src/config.js`** by `node tools/gen-docs.mjs` ([ADR 0018](adr/0018-generated-stat-tables.md)), so it changes when the config does.

![A rifle-squad firefight near point A](img/battle.jpg)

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
| AT team | 450 | 32.1 | 86.8 | 101.1 | 192.8 |
| Scout car | 450 | 20.1 | 6.3 | 5.4 | 13.9 |
| Battle tank | 1,000 | 17.9 | 32 | 46 | 32 |
| Gun tower L1 | 450 | 33.2 | 10.4 | 6 | 23.1 |
| Cannon tower L1 | 750 | 12.3 | 28.2 | 33.2 | 37.5 |
<!-- /gen:dps -->

## Time to kill

How long one attacker takes to destroy one target on its own. "—" means more than 10 minutes, which in practice means it can't.

<!-- gen:ttk -->
| Attacker ↓ / target → | Rifle squad | AT team | Scout car | Battle tank | Harvester | Gun tower | Barracks | Headquarters |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rifle squad | 8 s | 5 s | 33 s | 2m 00s | 1m 17s | 1m 21s | 2m 43s | 6m 02s |
| AT team | 20 s | 13 s | 4 s | 16 s | 10 s | 9 s | 18 s | 40 s |
| Scout car | 31 s | 21 s | 1m 01s | 3m 43s | 2m 24s | 2m 46s | 5m 32s | — |
| Battle tank | 35 s | 24 s | 12 s | 44 s | 28 s | 20 s | 39 s | 1m 27s |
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
- **Tanks survive.** At 1,400 health they outlast an AT team (a tank kills one in about 24 s), but their damage is low for the price. See the next section.

## Known balance problems

The generated tables surfaced two problems, recorded here rather than quietly changed because they're design decisions.

| Problem | Evidence (from the tables above) | Options | Recommendation |
|---|---|---|---|
| **The AT team outclasses the battle tank** | The AT team does about 2.7× the tank's DPS against vehicles and 2.2× against buildings, for 45% of the price. It destroys an HQ in about 40 s. | A. Rocket interval 3.4 → 5 s and building multiplier 1.3 → 0.8. B. AT team cost 450 → 650. C. Raise the cannon to 230 damage. | **A + C**: AT teams stay the vehicle answer but stop being the best siege unit, and tanks earn their 1,000 credits. Verify with three AI-vs-AI runs. |
| **The scout car can't raid** | It takes about 2m 24s to kill a harvester and loses to every other unit. | A. Machine-gun damage 9 → 14 and vehicle multiplier 0.25 → 0.45. B. Accept it as a scout only and drop the price to 300. | **A**: harassment gives fast units a purpose and pulls defenders out of position. |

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
   - every match finishing within 25 minutes of game time (the test only fails past 40 minutes; 25–40 prints a warning)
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
