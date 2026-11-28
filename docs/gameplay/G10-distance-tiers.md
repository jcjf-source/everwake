# Task G10 — Distance tiers

## Objective
Make distance from the sanctuary matter: richer loot and tougher enemies farther out, so the outer rings are worth building stamina, walked ground and cards for. See `EXPEDITION_REWORK.md` §6.

## Scope
- **Tiers** (`src/world/tiers.js`, pure; thresholds in tuning): `tierOf(world, h)` returns `inner` (distance 0–14), `mid` (15–28) or `deep` (29+), by `hexDistance(h, world.sanctuary)`. It is derived, never stored (README decision 21). Add `TIERS` (names, thresholds, enemy bonuses) to the tuning module.
- **Enemies:** an enemy's health and damage get its home tier's bonus (*draft*: mid +2 health, +1 damage; deep +4, +2). Apply it at run time where stats are read: on the map (`systems/enemies.js`, strikes and health) and in battle (`battleFlow.js` when it builds the battle's enemies, and in loot). Don't change `placeEnemies` or `ENEMY_LAYOUT_VERSION`. Existing saves keep their baseline, and an enemy's saved health stays valid (check it against its tier's max).
- **Find tables:** POI `finds` gain per-tier tables (`finds: { inner, mid, deep }`, with `inner` as today's table). Mid and deep add richer entries: more materials, potions, and gear more often. `rollFind` picks the table by the POI's tier. Bump `FIND_TABLE_VERSION` and record that finds already taken stay taken. Keep `validatePoiType` checking every tier's table.
- **Readout:** the first time in an expedition that you step into a tier further out, add an event ("You enter the Mid Wilds"). The tally records the deepest tier reached, and the report shows it.
- **Map dialog:** draw the tier rings as faint outlines on the map (one batched path per ring, as walked ground is drawn).

## Out of scope
Card loot by tier (G12), new enemy types, a larger world.

## Acceptance
Tests show: `tierOf` at the thresholds, enemy stats per tier on the map and in battle, find tables chosen by tier (seeded and repeatable), saves from before this task still loading with the same enemies, the tier event once per expedition per tier, and the report row. The rings show on the Map dialog on every viewport. The browser check mirrors the tier event in its expected readouts.
