# Task G14 — Upgrades, report and save checks

> Was G10 before the rework (2026-11-28). It has been rewritten for stamina and charged cards: the deck-based upgrade effects are gone.

## Objective
Link permanent upgrades to stamina and the pouch, report the new expedition stats, and bring the save checks up to date with everything since G01. See `EXPEDITION_REWORK.md` §7.

## Scope
- **Upgrades** (`src/data/upgrades.js`, effects derived through `effectsOf`):
  - **Endurance** (new): +4 max stamina per level, 3 levels (*draft* costs 30 / 60 / 100). Add `maxStaminaOf(game)` and use it wherever `BASE_STAMINA` is the day's ceiling today: `createExpedition`, `dawnStamina` (fatigue is taken from it) and the save migration.
  - **Bandolier** (new): +1 pouch capacity per level, 2 levels (*draft* costs 35 / 70). It feeds `pouchCapacityOf(game)` (G11). Lowering capacity never happens, because upgrades can't be unlearned.
  - **Scavenger:** keeps +yield. Gather costs 2 stamina instead of 3, at any level.
  - Survivor, Cartographer and Pathfinder are unchanged. (The planned "+1 stride per Walk" for Pathfinder is dropped.)
  - Update the effect text on the sanctuary screen. New effects appear from the next set-out.
- **Report** (`expedition.js`, `expeditionText`): add nights survived, stamina spent, the deepest tier reached (G10), battles won and fled, ambushes, and charged cards used, found, left behind and crafted. Decide whether nights or the deepest tier add insight (for example 2 per night survived, or a bonus per tier, so pushing deeper is rewarded) and record the decision. Old reports keep their stride and cards rows.
- **Saves:** make sure `restoreGame` cross-checks:
  - stamina ≤ `dayStamina` ≤ `maxStaminaOf(game)` (and the migration caps an old stride pool to the day);
  - between expeditions: no battle, no pending dawn (G09), threat and fatigue 0;
  - the pouch fits `pouchCapacityOf(game)`, with charges in range;
  - transient enemies exist only during an expedition;
  - the walked set is a subset of the known set.
  Add fuzz coverage for the new parts. Remove compatibility paths for old formats that are no longer needed, and say which ones.
- **Clean-up:** rename `src/data/deckTuning.js` to `expeditionTuning.js`, and `systems/stride.js` / `ui/strideText.js` to `stamina.js` / `staminaText.js`, updating imports, tests and the browser check.
- Update `docs/GAME_DESIGN.md` so it describes the stamina, night, battle and crafting loop instead of the turn clock and on-map combat.

## Acceptance
Each upgrade's effect is tested at each level and appears from the next set-out. The report shows the new stats. Saves from every stage (mid-day, at camp, mid-ambush, mid-battle, between expeditions) round-trip, and corrupted versions are refused with a clear reason. GAME_DESIGN.md is consistent with the game. Tests and the browser check pass.
