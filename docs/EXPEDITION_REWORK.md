# Expedition Rework — Stamina, Fatigue and Charged Battle Cards

**Status:** Built (2026-11-28). §1–§7 were built in G09–G14, and G15 tuned the numbers with the expedition simulation (`npm run sim`). §8 lists the targets and how the final values meet them. The values and the reasons for them are in `TECHNICAL.md` → "Simulation and tuning pass".
**Revises:** [`EXPEDITION_DECK.md`](EXPEDITION_DECK.md). Its movement deck, stride and card finds (§1–§3) are replaced. Its night, threat and battle-scene rules (§4–§5) still hold except where this document changes them.
**Keeps:** walked ground (G01), the camp screen and nightly tick (G05), hex battle scenes (G07–G08), the sanctuary, insight and upgrades (Task 12), and versioned saves (Task 13).

## The loop
1. **Explore.** Steps, gathers and searches spend **stamina** smoothly. Walked ground is cheap, and new ground costs double.
2. **Camp.** Stamina refills only at dawn. Each night eats food, adds **fatigue** (less stamina tomorrow) and raises **threat**, and may bring an **ambush** depending on where you camp.
3. **Fight.** Battles use your gear's cards and the basic actions, which never run out, plus **charged battle cards** from your pouch. Each charged card has 1–3 uses, and every play burns one.
4. **Die or return.**
   - **Die:** lose the pack and the pouch. Keep the map, walked ground, insight and blueprints.
   - **Return:** keep surviving cards with their charges, and the materials you carried. Spend insight on more stamina and pouch room, craft fresh cards from materials, and push farther out.

Going deeper pays: loot, card tiers and enemies all scale with distance from the sanctuary (§6).

---

## 1. Stamina and fatigue (built)
| Rule | Value |
|---|---|
| Day 1 stamina | `BASE_STAMINA` 28, +4 per Endurance level (G14) |
| Step | terrain move cost; × 2 onto ground never walked; free in the sanctuary ward |
| Gather, Search / Open / Read | 3 (free from the ward; Gather 2 with Scavenger, G14) |
| Eat, equip, fight, flee, wait, camp, return | 0 |
| Fatigue per night | 4 |
| Dawn stamina | max(8, the day's ceiling (28 + Endurance) − fatigue − 4 if hungry) |
| Rest at camp | 2 food besides supper; clears tonight's 4 fatigue |
| Nightfall | stamina < the cheapest step, Gather or Search in reach (never on sanctuary ground) |
| Day parts | morning, afternoon and evening are thirds of today's stamina; night is nightfall |
| Return to the sanctuary | clears fatigue, threat and the night count |

There is **no forced march**: night is a hard stop, and the only way on is to camp (README decision 14). Code and save details are in `TECHNICAL.md` → "Stamina and fatigue".

---

## 2. Night threat and ambushes (G09, built)
`EXPEDITION_DECK.md` §4.2–§4.3 and [G09](gameplay/G09-threat-and-ambush.md) as written, with the hand replaced by stamina:

| Threat | Effect |
|---|---|
| 0 | the world as it is now |
| 1 | enemies notice you from 1 hex further (capped at your sight) |
| 2 | an extra spawn each dawn beyond your sight (removed on return) |
| 3 | wolves in pairs; boars charge from 1 hex further |
| 4 | skeletons leave their ruins |
| 5+ | enemies +1 damage per level above 4 |

**Ambush chance** per night: camp site (sanctuary 0, woods 10%, open 20%, beside ruins or a cave 35%) + 5% per threat level, at most 90% (`THREAT` in tuning; kept as drafted in G15). A hit starts a battle you can't avoid, at the camp. It happens before dawn, so you fight on tonight's health and wake to the usual dawn.

Deferred: a −1 sight penalty in the evening (see §9).

---

## 3. Charged battle cards and the pouch (G11)
**Two kinds of battle card:**
- **Gear cards** (as now, `items.js` `battleCards`). They have unlimited uses: they go to the discard and come back on the reshuffle. With the basic actions (Strike, Step, Use item, Flee from the edge), they mean a fight is never a soft-lock.
- **Charged cards** have `charges` (1–3) and a `tier` (1 common, 2 uncommon, 3 rare). They are carried in the **pouch**, `game.player.pouch: [{ id, charges }]`, up to the pouch's capacity in cards (2 to start; G15 lowered it from 3).

**In a battle**, each pouch card is shuffled into the battle draw pile beside the gear cards. Playing one spends a charge. With charges left it goes to the discard as usual. At 0 it leaves the battle for good. When the battle ends, the pouch takes the charges that are left. A card at 0 is gone.

**The set** (numbers as tuned in G15; the effects marked *new* were added to `battle.js` in G11):

| Card | Tier | Charges | Effect | Craft cost |
|---|---|---|---|---|
| Herbal Surge | 1 | 2 | heal 4, +2 defense until your next turn (*new*: heal) | 4 herbs |
| Smoke Bomb | 1 | 1 | flee from any hex this turn (*new*: flee anywhere) | 1 wood, 2 herbs |
| Piercing Thrust | 2 | 3 | strike reach 2, +1 attack, ignores defense (*new*: pierce) | 3 wood, 3 stone |
| Whirlwind | 2 | 2 | strike every enemy beside you, +1 attack | 1 wood, 3 stone |
| Fire Flask | 3 | 1 | strike reach 3, +2 attack, 1 damage to each enemy beside the target (*new*: splash) | 2 wood, 1 stone, 2 herbs |

The battle panel shows uses on the card: "Whirlwind · 2 uses". The Pack dialog lists the pouch, and you can drop a card there to make room.

**Endings:** defeat clears the pouch with the pack. A return keeps it, and the next expedition sets out with it. A fresh game starts with an empty pouch.

---

## 4. Loot and blueprints (G12, built)
- **Card loot:** find tables (`data/pois.js`) and enemy loot (`data/enemies.js`) can hold `{ card: id }` entries, a charged card at full charges. Which cards can appear depends on the distance tier (§6): tier 1 cards everywhere, tier 2 from the Mid Wilds out, and tier 3 only in the Deep Frontier.
- **A full pouch** leaves the card behind: "You find a Fire Flask · your pouch is full, so you leave it". The readout says so, and drop-to-make-room in the Pack dialog is the remedy.
- **Blueprints** (`game.progress.blueprints: [id]`) are permanent recipes that survive defeat. Two are known from the start: Herbal Surge and Piercing Thrust. A shrine read, or a find in a Deep Frontier ruin, can unlock one you don't know yet. The shrine gets back the card-find role it had in G06.

## 5. Sanctuary crafting (G13, built)
The sanctuary screen gains a **Prepare** section above Set out. It lists every known blueprint with its cost, its charges and a **Craft** button. Crafting is enabled when the pack holds the materials and the pouch has room. It takes the materials and adds the card at full charges. Crafting happens only between expeditions, so materials must be carried home. That is a new reason to return rather than die.

## 6. Distance tiers (G10, built)
| Tier | Hex distance from the sanctuary | Loot | Enemies |
|---|---|---|---|
| Inner Wilds | 0–14 | find tables as now; tier 1 cards | as now |
| Mid Wilds | 15–28 | richer tables; tier 2 cards | +2 health, +1 damage |
| Deep Frontier | 29+ (to the world's edge at 40) | richest tables; tier 3 cards and blueprints | +4 health, +2 damage |

A place's tier is derived from where it is (`tierOf(h)`), never stored. Enemy stats scale from their **home** hex's tier at run time, so the enemy layout, and the save baseline, is unchanged. Find tables gain per-tier entries, so `FIND_TABLE_VERSION` goes up. The readout notes the tier when you first cross into it ("You enter the Mid Wilds"), and the Map dialog shows the tier rings.

## 7. Progression (G14, built)
| Upgrade | Effect |
|---|---|
| Survivor | +4 max health per level (unchanged) |
| Cartographer | +1 sight per level (unchanged) |
| Pathfinder | stealth (unchanged; the planned stride bonus is dropped) |
| Scavenger | +1 gather yield per level, and Gather costs 2 stamina instead of 3 |
| **Endurance** (new) | +4 max stamina per level, 3 levels (costs 30 / 60 / 100) |
| **Bandolier** (new) | +1 pouch capacity per level, 2 levels (costs 35 / 70) |

Endurance raises the day-1 stamina and the figure fatigue is taken from (`maxStaminaOf(game)` replaces `BASE_STAMINA` in `dawnStamina` and `createExpedition`). The report adds nights survived, stamina spent, battles, ambushes, and charged cards used, found and crafted. Insight gains a **depth** part, 5 per tier beyond the Inner Wilds reached (G15 lowered it from 8); nights earn none (README decision 23).

## 8. Tuning targets (G15)
- Day 1's stamina covers the walked ground near home comfortably, without tedious stops.
- Early on, fatigue and threat push a cautious player home around night 3–4. Endurance, walked ground and better cards stretch that.
- Charges are scarce by day 3, but gear cards and the basic actions keep every fight winnable or fleeable.
- A cautious player is rarely defeated, and a greedy one sometimes is.

**How the tuned values meet them** (G15, 50 seeds × 6 expeditions; details in `TECHNICAL.md`):
- Day 1: met. The first day maps about 50 hexes, and later expeditions walk out to the old frontier on day 1 and still map new ground.
- Night 3–4: met on the first expedition (the cautious player turns home on night 3). Later expeditions turn home on night 1–2. The frontier soon sits at the edge of what a cautious walk home allows, so Endurance and walked ground push that edge outwards rather than adding nights. Proposal 2 in `TECHNICAL.md` would change that.
- Charges: met with a pouch of 2. About 4 charges are left on day 3, and with an empty pouch the cautious player won or fled every fight.
- Defeats: cautious 0.3%; greedy 10% on the first expedition and 0–4% after it.

---

## 9. Decisions and what's deferred
Settled decisions are numbered in [`gameplay/README.md`](gameplay/README.md) (14–22). Change them there.

**Deferred, not in any task yet:**
- An evening sight penalty (−1, offset by a torch or Cartographer).
- A larger, chunked world (`WORLD_RADIUS` in `src/main.js` is 40).
- Recharging a used card at the sanctuary instead of crafting a new one.
