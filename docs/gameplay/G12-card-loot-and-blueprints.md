# Task G12 — Card loot and blueprints

## Objective
Put charged cards in the world as loot, scaled by distance, and let rare places teach permanent recipes. See `EXPEDITION_REWORK.md` §4 and README decisions 19–20.

## Scope
- **Card loot:** find tables (`data/pois.js`, per tier since G10) and enemy loot tables (`data/enemies.js`) accept `{ card: id }` entries, a charged card at full charges. Tier 1 cards can appear everywhere, tier 2 from the Mid Wilds out, and tier 3 only in the Deep Frontier. Validation refuses a card above its table's tier. Bump `FIND_TABLE_VERSION`.
- **Into the pouch:** a found card goes into the pouch (`systems/pouch.js`). If the pouch is full the card is left behind, and the event says so (`{ card, left: true }`): "You find a Fire Flask · your pouch is full, so you leave it" (README decision 20).
- **Blueprints** (`game.progress.blueprints: [id]`): start with Herbal Surge and Piercing Thrust (*draft*). Reading a shrine has a seeded chance (*draft* 1 in 3) to teach a blueprint you don't know, picked from the shrine's tier and below. A Deep Frontier ruin's table holds rare `{ blueprint: true }` entries. With nothing left to learn, the roll gives nothing. The event and readout say "You learn to make Smoke Bombs". Blueprints survive defeat and returns.
- **Journal:** record blueprints learned, with where they were found.
- **Tally and report:** cards found and left behind, and blueprints learned.
- **Saves:** add `progress.blueprints` (older saves start with the two defaults). Refuse unknown or duplicate ids.

## Out of scope
Crafting from blueprints (G13).

## Acceptance
Tests show: card finds by tier (seeded and repeatable), the full-pouch case, shrine and deep-ruin blueprints (nothing when all are known), blueprints kept through a defeat, the tally, and saves. The browser check mirrors card and blueprint events in its expected readouts, and finds a card on a fixed seed.
