# Task G11 — Battle pouch and charged cards

## Objective
Add scarce, high-impact battle cards with a few uses each, carried in a pouch between fights, alongside the gear cards that never run out. See `EXPEDITION_REWORK.md` §3 and README decisions 15–18.

## Scope
- **Card data** (`src/data/battleCards.js`): charged cards have `charges` (1–3) and `tier` (1–3). Gear cards have neither and stay unlimited. Add the draft set (Herbal Surge, Smoke Bomb, Piercing Thrust, Whirlwind, Fire Flask) with their craft costs (`craft: { wood, stone, herbs }`, used in G13). Extend the card validation.
- **New effects** (`src/systems/battle.js`): `heal` (restores health, up to max), `fleeAnywhere` (Flee from any hex this turn), `pierce` (the strike ignores defense and block) and `splash` (damage to each enemy beside the target). Reach above 1 already works. Each effect gets its own tests.
- **The pouch** (`game.player.pouch: [{ id, charges }]`): capacity from `pouchCapacityOf(game)` (3, *draft*; G14's Bandolier adds to it). `systems/pouch.js` adds, removes and drops cards, refuses a full pouch, and keeps charges between 1 and the card's maximum.
- **In battle:** `battlePlayerFrom` adds each pouch card to the battle draw pile as its own instance, tracking charges. Playing one spends a charge. With charges left it goes to the discard; at 0 it leaves the battle. When the battle ends, `battleFlow.js` writes the charges back to the pouch, and cards at 0 are removed. A saved battle keeps each instance's charges.
- **Endings** (`expedition.js`): defeat clears the pouch with the pack. A return keeps it. A new game starts with an empty pouch.
- **UI:**
  - The battle panel shows uses on the card ("Whirlwind · 2 uses") and in its accessible name.
  - The Pack dialog lists the pouch, with a Drop button per card. Dropping is a pipeline action with `cost: 0` (no turn, no stamina, nothing reacts; the pipeline still supports these), so it is logged and saved.
  - The readout says when a card burns out ("Fire Flask is spent").
- **Testing aid:** until G12 and G13 add real sources, a `?debug=pouch` URL option fills the pouch with the draft set on a new game, so the browser check and manual play can use them.
- **Saves:** a new format version adds `player.pouch` (older saves load with an empty pouch) and charges in a saved battle. Refuse unknown ids, charges out of range, a pouch over capacity, and a battle whose instances don't match the pouch.

## Out of scope
Finding or crafting cards (G12, G13), the Bandolier upgrade (G14).

## Acceptance
Tests show: each new effect; charges spent per play; a card returning in the same fight while it has charges and leaving at 0; the pouch updated after a win, a flee and a defeat; return and defeat rules; and save round trips mid-battle and between fights, with corrupted pouches refused. A fight with an empty pouch plays exactly as before. The browser check fights a battle with a debug pouch, plays a charged card to 0 and checks the uses shown, and drops a card in the Pack dialog.
