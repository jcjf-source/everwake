# Gameplay tasks — Expedition Deck and Rework

These tasks build the design in [`../EXPEDITION_DECK.md`](../EXPEDITION_DECK.md), as revised by [`../EXPEDITION_REWORK.md`](../EXPEDITION_REWORK.md). Daily stamina pays for actions, every night makes the expedition harder, and fights happen in separate battle scenes with gear cards and limited-use charged cards. Run the tasks one at a time with the usual prompt ([`../TASK_PROMPT.md`](../TASK_PROMPT.md)) and rules ([`../AI_RULES.md`](../AI_RULES.md)). Read the design documents as well as the task file. Where this folder and a design document disagree, this folder wins, because it records the decisions made during review (see below).

## Order
| # | Task | Depends on | Status |
|---|---|---|---|
| G01 | [Walked ground](G01-walked-ground.md) | — | done |
| G02 | [Movement deck core](G02-movement-deck-core.md) | — | superseded |
| G03 | [Stride costs](G03-stride-costs.md) | G01, G02 | superseded |
| G04 | [Hand bar and route preview](G04-hand-and-route-ui.md) | G03 | superseded |
| G05 | [Nightfall, camp and the nightly tick](G05-nightfall-and-camp.md) | G04 | done (revised for stamina) |
| G06 | [Finding movement cards](G06-card-finds.md) | G03 | superseded |
| G07 | [Battle rules](G07-battle-rules.md) | — (pure module) | done |
| G08 | [Battle scene](G08-battle-scene.md) | G07, G04 | done |
| — | Stamina and fatigue ([`EXPEDITION_REWORK.md`](../EXPEDITION_REWORK.md) §1) | G01, G05 | done; replaces G02–G04 and G06 |
| G09 | [Threat levels and night ambushes](G09-threat-and-ambush.md) | G05, G08 | done |
| G10 | [Distance tiers](G10-distance-tiers.md) | G08 | done |
| G11 | [Battle pouch and charged cards](G11-charged-battle-cards.md) | G08 | done |
| G12 | [Card loot and blueprints](G12-card-loot-and-blueprints.md) | G10, G11 | done |
| G13 | [Sanctuary crafting](G13-sanctuary-crafting.md) | G12 | done |
| G14 | [Upgrades, report and save checks](G14-progression-and-report.md) | G09, G13 | done |
| G15 | [Simulation and tuning pass](G15-playtest-tuning.md) | G14 | built; manual playtest notes still to come |

G10 and G11 don't depend on each other or on G09, so they can go in either order. Everything else follows the table. (G14 and G15 were G10 and G11 before the rework. They were renumbered and rewritten because their deck-based scope no longer applied.)

**Where this fits in the roadmap:** Tasks 14 (UI polish) and 15 (GitHub Pages) are still open. Task 15 doesn't conflict with this work and can go first. Task 14 polishes a HUD that G09, G11 and G13 will still change, so do it **after** G15, or keep it to the parts these tasks don't touch.

## Decisions made during review
These settle the design's open questions and the gaps found when the design was checked against the code. Change them here if you decide differently. Decisions 1–13 come from the first review. Where the rework changed one, a note says how.

1. **No roads.** Roads have been dropped from the game, and the Road March card and road terrain have been removed from the proposal. Don't add road terrain or road rules.
2. **Healing outside battle** (§9.1) costs **no stride** (now: no stamina). Eating is still an action, so it still takes one internal turn and enemies still react.
3. **Fleeing a battle** (§9.2) is **free from the arena edge**, as drafted. Enemies you flee from switch to `returning`, so the battle doesn't start again on your next step.
4. **Hungry** (§9.3), **hand size and stride values** (§9.4): use the drafted values. All tuning numbers live in one data module so the tuning pass (now G15) can change them in one place. *Rework:* there is no hand. Stamina, fatigue and hunger values are in `expeditionTuning.js` (`deckTuning.js` until G14).
5. **Found cards** (§9.5) last for **this expedition only**. *Rework:* obsolete, because movement cards are gone. Charged battle cards follow decision 17.
6. **Threat** (§9.6) **resets with every expedition**.
7. **Battle deck** (§9.7) comes from **gear only**. *Rework:* revised by decision 15.
8. **Turns stay** as the internal step. Every action that costs stride (now: stamina), plus eating, equipping, making camp and every battle turn, is still one turn through the existing pipeline (`src/core/game.js`), so enemy reactions, logging, the tally and autosave keep working. Stamina is a second cost checked in `validate`. A refused action costs neither.
9. **Food for supper** means one unit of any food-like consumable (`food`, then `rations`). Healing items (herbs, potions) don't count.
10. **Shallow water with Wade:** "normal cost" means shallow water costs **1** (as if it were grassland) while that stride lasts. The ×2 new-ground rule still applies on top. *Rework:* obsolete, because Wade is gone.
11. **The arena** is a **radius-3 hex** area (37 hexes) around the place where the battle started, not a 7×7 block, because the map is a hex grid.
12. **Saving mid-battle and mid-day:** as in Task 13, everything in the game object is saved. A reload resumes the same stamina and battle (and, from G11, the same pouch and charges).
13. **Phone support during these tasks:** desktop and portrait phone (390×844) are full targets: layouts fit, touch targets are comfortable, and the browser check asserts both. Landscape phone (844×390) only has to **not break**: nothing overlaps the map's focus or the context row in a way that blocks play, and every control can be reached (scrolling inside a panel is fine). Compact landscape layouts are left to Task 14. The browser check still runs all four viewports, but on 844×390 it only checks overlap and reachability, not layout details.

### Rework decisions (2026-11-28)
14. **No forced march.** When stamina can't pay for any action, night falls and camping is the only way on. Health is never spent as stamina.
15. **Gear cards stay unlimited**, and the basic actions are always there. The **pouch** adds charged cards on top of the gear's deck, shuffled into the same battle draw pile. A fight never soft-locks for want of a card.
16. **Charges belong to the card for the whole expedition.** Every play spends one. A card with charges left goes to the battle's discard pile and can come round again in the same fight. At 0 it leaves the battle and the pouch. Nothing refills charges in the field.
17. **Endings:** defeat loses the pouch with the pack. A return keeps it, charges and all. A new game starts with an empty pouch.
18. **Pouch capacity counts cards, not charges.** It starts at 2 (G15; drafted at 3), and Bandolier adds to it (G14).
19. **Blueprints are permanent** (`game.progress`, kept through defeat). Two are known from the start. Crafting happens only on the sanctuary screen between expeditions, from materials in the pack.
20. **A full pouch leaves a found card behind**, and the readout says so. Make room by dropping a card in the Pack dialog.
21. **Distance tiers are derived, never stored:** from `hexDistance` to the sanctuary, with tiers starting at 15 and 29 (kept in G15). Enemies scale by their home hex's tier at run time, so the enemy layout and the save baseline don't change.
22. **The ambush comes before dawn** (tick step 5). You fight on tonight's health, and dawn follows if you win or flee.

### G14 decisions (2026-11-28)
23. **Insight for depth, not nights.** Each distance tier beyond the Inner Wilds reached adds `INSIGHT.tier` (5 since G15; drafted at 8). Nights add nothing, because camping in the ward is safe and could be farmed.
24. **Old saves:** formats 1–4 (before the battle scene) are refused with a reason; format 5 (the format on `main`) and later still load. Map memory version 1 and world changes version 1 no longer load either.
25. **Endings settle the expedition:** threat, fatigue and hunger are 0 between expeditions, and the save checks require it.
26. **The browser check's plenty of stamina** comes from `?debug=stamina`, which refills the day after every turn, because a save can no longer hold more than the day's ceiling. This reverses the G03 note that the check never used a debug switch.

### G15 decisions (2026-11-28)
27. **The simulation is the tuning tool.** `npm run sim` (`tools/sim/`) plays seeded runs through the real pipeline with the cautious, greedy and rusher strategies. Rerun it after changing any tuning value, and record the new numbers in `TECHNICAL.md` → "Simulation and tuning pass". The cautious strategy also turns home on the threat (a 40% ambush chance in the open), because the stamina rule alone kept it lingering near home on the stamina floor.
28. **Tuned values:** pouch capacity 2, Piercing Thrust 3 wood + 3 stone, Herbal Surge 4 herbs, depth insight 5 per tier. Everything else stays as drafted. Charges were left alone so that saved cards stay valid.
29. **A cramped arena never throws** (a crash fix found by the simulation): when no free open hex is left, a fighter keeps their own hex if it is walkable on the map (shallow water), else the nearest free walkable one. Battle saves accept walkable positions to match.
30. **Rule proposals are open, not decided:** depth insight once per tier, cheaper walked ground, an unreachable ambusher giving up, and a starting card for the first expedition (`TECHNICAL.md`, "Proposals").

## Notes for every task
- Keep the simulation pure and seeded. Shuffles and rolls use `src/core/rng.js` / `hashInts` with seeds from (world seed, expedition, day), never `Math.random()`.
- Add a versioned save form for every new piece of state, and validation in `restoreGame` that never half-applies (see TECHNICAL.md, "Persistence").
- `tools/browser/check-world.mjs` mirrors readouts and turn results in Node. Update it with every task that changes readouts, costs or flows, and run `npm run check:browser`.
- Record decisions in `docs/TECHNICAL.md` under "Expedition deck", update `docs/CHANGELOG.md`, and tick the task in `docs/ROADMAP.md`.
