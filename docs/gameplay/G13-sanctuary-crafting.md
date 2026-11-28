# Task G13 — Sanctuary crafting

## Objective
Turn materials carried home into fresh charged cards before setting out, so a safe return is worth more than a death. See `EXPEDITION_REWORK.md` §5 and README decision 19.

## Scope
- **Crafting rule** (`systems/crafting.js`, pure): `checkCraft(game, id)` and `craft(game, id)`. Allowed only between expeditions (on the sanctuary screen), for a known blueprint, when the pack holds the card's `craft` cost and the pouch has room. It takes the materials from the pack and adds the card at full charges. Refusals: `notKnown`, `noMaterials` (with what is missing), `pouchFull`, `onExpedition`. It works like learning an upgrade (`progression.js` `buyUpgrade`): it isn't a turn, because the pipeline refuses actions between expeditions, and the game is saved straight after.
- **Sanctuary screen** (`ui/sanctuaryPanel.js`): a **Prepare** section above Set out lists every known blueprint with its charges, its cost, what you hold ("2 / 3 herbs") and a Craft button. The button is disabled with a reason when crafting is refused. The pouch is shown with its capacity and a Drop button per card. Crafting re-renders in place and keeps focus, as learning an upgrade does.
- **Report:** cards crafted this time at home appear in the next expedition's report (or record them in a sanctuary log line, whichever reads better; decide and record it).

## Out of scope
Recharging used cards (deferred, `EXPEDITION_REWORK.md` §9), crafting in the field.

## Acceptance
Tests show: crafting each draft card from exact materials, each refusal, materials leaving the pack, the card arriving at full charges, and no crafting during an expedition. The Prepare section works on desktop and portrait phone with keyboard and touch, and doesn't break on landscape phone (README decision 13). The browser check crafts a card after a return and sets out with it in the pouch.
