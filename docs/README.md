# Spearpoint documentation

| If you want to… | Read |
|---|---|
| Understand the game: units, structures, economy, AI | [GAME_DESIGN.md](GAME_DESIGN.md) |
| See how strong things are and what's out of balance | [BALANCE.md](BALANCE.md) |
| Learn every key and mouse action | [CONTROLS.md](CONTROLS.md) |
| Understand the code: modules, data model, loop, navigation | [ARCHITECTURE.md](ARCHITECTURE.md) |
| Know why it's built this way | [Decision records (ADRs)](adr/README.md) |
| See what's next, what's broken, and the risks | [ROADMAP.md](ROADMAP.md) |
| Run the tests or the release checklist | [TESTING.md](TESTING.md) |
| Make a change | [CONTRIBUTING.md](../CONTRIBUTING.md) |
| Brief an AI coding session | [PROMPT.md](../PROMPT.md) |
| See what changed | [CHANGELOG.md](../CHANGELOG.md) |

```mermaid
flowchart TD
    CFG[(src/config.js)] -->|generates tables| GD[GAME_DESIGN] & BAL[BALANCE]
    GD --> BAL
    BAL -->|problems feed| RM[ROADMAP]
    ARCH[ARCHITECTURE] --> ADR[ADRs]
    ADR --> ARCH
    TEST[TESTING] -->|soak results| BAL
    RM -->|milestones| CL[CHANGELOG]
    PROMPT[PROMPT.md] -.->|points to| GD & ARCH & ADR & RM & TEST
```

## Glossary

| Term | Meaning |
|---|---|
| **Command view** | The overhead RTS camera |
| **Possess / take control** | Control a unit directly in first or third person |
| **Acting leader** | A possessed soldier, whom the squad forms up on |
| **Squad** | The unit of command. Infantry squads have 4–6 soldiers; a vehicle is a squad of one. |
| **Order** | `move`, `amove` (attack-move) or `attack` (a specific unit or structure) |
| **Hold point** | Where a squad waits after T or G while you control a squadmate |
| **Build radius** | The area around finished structures where you can build (42 m plus HQ upgrades) |
| **Expansion** | A refinery placed beside a remote ore field, outside the build radius |
| **Dock** | The pad in front of a refinery where harvesters unload |
| **Pop / population** | Army size counted against the cap of 100 (infantry 1, vehicles 2–4) |
| **Wave** | A group of AI squads sent together against your nearest structure |
| **Raid** | AI squads sent to contest capture points |
| **Staging point** | Where the AI gathers squads before a wave, about 50 m in front of its HQ toward the centre |
| **Soak test** | A full AI-vs-AI match at 16× speed, used as a regression and balance check |
| **gen block** | A table between `<!-- gen:name -->` markers, rewritten by `tools/gen-docs.mjs` |
