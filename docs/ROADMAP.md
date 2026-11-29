# EVERWAKE — Roadmap

Task files are executed one at a time. Mark a task complete only after its acceptance criteria are tested. Keep the game runnable after every task.


## Milestone 0 — Project baseline
- [x] Task 00: Project setup and runnable shell (2026-11-27)

**Exit criteria:** browser opens the app; repository structure and run/deploy instructions exist.

## Milestone 1 — Hex foundation
- [x] Task 01: Hex grid math and selection (2026-11-27)
- [x] Task 02: Canvas renderer and camera (2026-11-27)
**Exit criteria:** grid draws, pans/zooms, and tile picking remains accurate.

## Milestone 2 — World and exploration
- [x] Task 03: Deterministic terrain generation (2026-11-27)
- [x] Task 04: Click-to-move and hex A* pathfinding (2026-11-27)
- [x] Task 05: Fog of war and exploration map (2026-11-27)
**Exit criteria:** explore a repeatable map and reveal/remember terrain.

## Milestone 3 — Turn-based game loop
- [x] Task 06: Action/turn clock (2026-11-27)
- [x] Task 07: Resource nodes and contextual interactions (2026-11-27)
- [x] Task 08: Points of interest and discoveries (2026-11-27)
**Exit criteria:** actions consume turns and exploration provides tangible rewards.

## Milestone 4 — Threats
- [x] Task 09: Enemy entities and basic AI (2026-11-27)
- [x] Task 10: Tactical combat and defeat handling (2026-11-27)
**Exit criteria:** encounter, fight, flee, and lose health reliably.

## Milestone 5 — Expedition progression
- [x] Task 11: Inventory, equipment, consumables (2026-11-27)
- [x] Task 12: Death, expedition summary, permanent upgrades, sanctuary return (2026-11-27)
- [x] Task 13: Persistence and save safety (2026-11-27)
**Exit criteria:** complete multiple expeditions in one persistent world and progress between them.

## Milestone 6 — Usability and deployment
- [ ] Task 14: Responsive UI, polish, accessibility pass (includes compact landscape-phone layouts for the Wake bar, the event panel, the battle scene and the sanctuary Prepare section: `TECHNICAL.md` standing decision 13)
- [ ] Task 15: GitHub Pages deployment verification
**Exit criteria:** usable on desktop and mobile browser, documented deployment, no blocking errors.

## Gameplay: Expedition deck and rework
- [x] G01–G15 (2026-11-28): walked ground, battle rules and scenes, distance tiers, the battle pouch and charged cards, card loot and blueprints, sanctuary crafting, upgrades and the report, and the simulation. The movement deck, stamina, nights, camping and threat they also built were replaced by the exploration rework. Their task files were removed after W07 (see git history); the decisions still in force are in `TECHNICAL.md` → "Standing decisions". G15's manual playtest notes are left to the playtest after W14 (`EXPLORATION_REWORK.md` §14).

## Exploration rework
The design is `docs/EXPLORATION_REWORK.md` (approved 2026-11-28), and its §13 is the task list: each row there is the task's scope. It replaces stamina, fatigue, nights and threat with the Wake (W06), and POI find tables with events and reward picks (W03–W04). W01–W05 are a trial on ruins only, followed by a playtest gate before W06 starts. Do Task 14 after this work, or keep it to parts it doesn't touch.
- [x] W01: Event engine (2026-11-28)
- [x] W02: Event panel (2026-11-28)
- [x] W03: Ruins events (2026-11-28)
- [x] W04: Reward picks and relics (2026-11-28)
- [x] W05: Sighting and hints (2026-11-28)
- [x] Playtest gate (after W05; passed 2026-11-28)
- [x] W06: The Wake (2026-11-28)
- [x] W07: Travel events and auto-walk (2026-11-28)
- [x] W08: Events for every site type (2026-11-29)
- [x] W09: Waystones and the hold (2026-11-29)
- [x] W10: The Hound (2026-11-29)
- [x] W11: Anomalies and probing (2026-11-29)
- [x] W12: Leads, lore and remains (2026-11-29)
- [x] W13: Research and tools (2026-11-29)
- [ ] W14: Simulation and tuning
**Exit criteria:** arriving at a site means choosing between options with different costs and risks. Rewards are picked, and relics change how a run plays. The Wake gives every expedition a rising arc and forces a return. Research opens new parts of the world.

## Rules for task execution
1. Read `GAME_DESIGN.md`, `TECHNICAL.md`, `AI_RULES.md`, `ROADMAP.md`, and the selected task file.
2. Work only on the selected task and its necessary dependencies. If a dependency is missing, stop and report it rather than building unrelated features.
3. Test the behavior, not only the code. Use existing tests and add focused tests where appropriate.
4. Update this roadmap, technical notes, and changelog when changes are completed.
5. Do not mark a task done until acceptance criteria are satisfied.
6. Keep the app runnable at each stopping point.
