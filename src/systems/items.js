/**
 * Item actions (Task 11): using consumables and changing equipment.
 *
 * Each is one action through the turn pipeline (core/actions.js), costing
 * one turn, so enemies react to it like any other action:
 *  - use { item }: a consumable heals `heal` health, up to the maximum;
 *  - equip { item }: wear a carried piece of gear in its slot (the one it replaces is
 *    carried again);
 *  - unequip { slot }: take off what is worn there.
 * The checks change nothing, so a refused action costs no turn.
 *
 * Simulation only (no DOM).
 */
import { CONSUMABLE_IDS, ITEMS, SLOTS, itemDef, slotOf, sortItems, gearKey } from '../data/items.js';
import { addItem, countOf, equip, equippedIn, removeItem, unequip, gearRules } from './inventory.js';
import { playerStats } from './combat.js';
import { pouchCapacityOf, pouchList } from './pouch.js';
import { deckList, deckSize, asideList, asidePlace, awayReason, checkSlotRelicHere, activeDeckBuilds, pruneAside, provenTechniques, ASIDE_MAX } from './deck.js';
import { relicRule, noteRule, relicList, relicSlotsOf, isRelicKnown } from './relics.js';

// ---------------------------------------------------------------- use

/**
 * May the player use `item` now? Refusals: `notUsable` (unknown, material or
 * equipment), `noItem` (none carried), `fullHealth`.
 */
export function checkUse(game, item) {
  const def = itemDef(item);
  if (!def || def.kind !== 'consumable') return { ok: false, reason: 'notUsable' };
  if (countOf(game.player.inventory, item) < 1) return { ok: false, reason: 'noItem' };
  if (game.player.health >= game.player.maxHealth) return { ok: false, reason: 'fullHealth' };
  return { ok: true };
}

/**
 * What `item` heals now: its amount, or half of it (rounded up) under a
 * slotted Thornknot (W04, relic rule `halfHeal`).
 */
export function healOf(game, item) {
  const heal = ITEMS[item].heal;
  return relicRule(game, 'halfHeal').includes(item) ? Math.ceil(heal / 2) : heal;
}

/**
 * Use one `item` (validated): heal by its amount (healOf), up to the
 * maximum. A heal halved by a relic says so (`halved`), and shows that
 * relic's catch (a `relicRevealed` event follows, W04).
 */
export function useItem(game, item) {
  const p = game.player;
  removeItem(p.inventory, item, 1);
  const halved = relicRule(game, 'halfHeal').includes(item);
  const healed = Math.min(healOf(game, item), p.maxHealth - p.health);
  p.health += healed;
  return [
    { type: 'used', item, healed, health: p.health, maxHealth: p.maxHealth, left: countOf(p.inventory, item), ...(halved ? { halved: true } : {}) },
    ...(halved ? noteRule(game, 'halfHeal') : []),
  ];
}

/** Consumables the player could use now: `[{ item, def, count, heal }]` (none at full health). */
export function useOptions(game) {
  const p = game.player;
  if (p.health >= p.maxHealth) return [];
  return CONSUMABLE_IDS.filter((id) => countOf(p.inventory, id) > 0).map((id) => ({
    item: id, def: ITEMS[id], count: countOf(p.inventory, id), heal: Math.min(healOf(game, id), p.maxHealth - p.health),
  }));
}

// ---------------------------------------------------------------- equipment

/**
 * May the player put on `item`? Refusals: `notEquipment`, `noItem` (no spare
 * one carried), `alreadyEquipped` (the same item is already worn there).
 */
export function checkEquip(game, item) {
  const slot = slotOf(item);
  if (!slot) return { ok: false, reason: 'notEquipment' };
  const inv = game.player.inventory;
  if (countOf(inv, item) < 1) return { ok: false, reason: 'noItem' };
  if (equippedIn(inv, slot) === item) return { ok: false, reason: 'alreadyEquipped' };
  return { ok: true, slot };
}

const statsNow = (game) => {
  const { attack, defense } = playerStats(game.player);
  return { attack, defense };
};

/** Put on `item` (validated). */
export function equipItem(game, item) {
  const slot = slotOf(item);
  const replaced = equip(game.player.inventory, item);
  pruneAside(game);
  return [{ type: 'equipped', item, slot, replaced, ...statsNow(game) }];
}

/** May the player take off what is worn in `slot`? Refusals: `badSlot`, `emptySlot`. */
export function checkUnequip(game, slot) {
  if (typeof slot !== 'string' || !SLOTS.includes(slot)) return { ok: false, reason: 'badSlot' };
  if (!equippedIn(game.player.inventory, slot)) return { ok: false, reason: 'emptySlot' };
  return { ok: true };
}

/** Take off what is worn in `slot` (validated). */
export function unequipSlot(game, slot) {
  const item = unequip(game.player.inventory, slot);
  pruneAside(game);
  return [{ type: 'unequipped', item, slot, ...statsNow(game) }];
}

// ---------------------------------------------------------------- a testing aid

/**
 * The pieces `?debug=gear` puts in the pack of a new game (main.js): there
 * is no loot for built gear yet, so this is the one way to hold some.
 * `[base, affixes]` as gearKey takes them.
 */
export const DEBUG_GEAR = Object.freeze([
  ['shortSword', [{ id: 'keen', level: 2 }, 'quickening']],
  ['hatchet', ['serrated', 'cruel']],
  ['ashStaff', [{ id: 'marks', level: 2 }]],
  ['ringMail', [{ id: 'stalwart', level: 2 }, 'warding']],
  ['paddedJerkin', ['barbed']],
  ['buckler', ['sturdy']],
  ['torch', ['keen']],
  ['bronzeToken', ['barbed', 'warding']],
  ['haresFoot', ['stalwart']],
]);

/** Put one of each DEBUG_GEAR piece in the pack. Returns their ids. */
export function fillDebugGear(game, pieces = DEBUG_GEAR) {
  return pieces.map(([base, affixes]) => {
    const id = gearKey(base, affixes);
    addItem(game.player.inventory, id, 1);
    return id;
  });
}

// ---------------------------------------------------------------- the inventory view

/**
 * Everything the inventory panel shows, derived from the one inventory:
 *  - `stats`: attack, defense, health;
 *  - `passives`: what the gear worn changes in a fight, `{ rule: n }` (systems/inventory.js gearRules);
 *  - `slots`: `[{ slot, item, def, unequip }]` (`unequip` is its check);
 *  - `items`: carried items in ITEM order, each `{ item, def, count, action }`
 *    where `action` is the item's button: `{ type: 'use' | 'equip', check }`
 *    or null for materials. A failed check is shown as a disabled button;
 *  - `pouch`, `pouchCapacity`, `drop` (G11): the charged battle cards
 *    carried, how many fit, and whether one can be dropped now.
 */
export function inventoryView(game) {
  const p = game.player;
  const inv = p.inventory;
  const { attack, defense, focus } = playerStats(p);
  const slots = SLOTS.map((slot) => {
    const item = equippedIn(inv, slot);
    return { slot, item, def: item ? itemDef(item) : null, unequip: checkUnequip(game, slot) };
  });
  const items = sortItems(Object.keys(inv.items).filter((id) => countOf(inv, id) > 0)).map((id) => {
    const def = itemDef(id);
    let action = null;
    if (def.kind === 'consumable') action = { type: 'use', check: checkUse(game, id) };
    else if (slotOf(id)) action = { type: 'equip', check: checkEquip(game, id) };
    return { item: id, def, count: countOf(inv, id), action };
  });
  // G11: the pouch, and whether a card can be dropped now (only on an expedition, outside a battle).
  const drop = game.expedition && game.expedition.status !== 'active' ? { ok: false, reason: 'noExpedition' }
    : game.battle ? { ok: false, reason: 'inBattle' } : { ok: true };
  return {
    stats: { attack, defense, focus, health: p.health, maxHealth: p.maxHealth }, passives: gearRules(inv), slots, items,
    // W04: relics carried, whether each can be slotted or unslotted now, and whether its catch is known.
    relics: relicList(game).map((r, index) => ({
      index, id: r.id, slotted: r.slotted, known: isRelicKnown(game, r.id),
      check: game.expedition && game.expedition.status !== 'active' ? { ok: false, reason: 'noExpedition' }
        : game.battle ? { ok: false, reason: 'inBattle' } : checkSlotRelicHere(game, index, r.id, !r.slotted),
    })),
    relicSlots: relicSlotsOf(game),
    pouch: pouchList(game), pouchCapacity: pouchCapacityOf(game), drop,
    // The run deck (systems/deck.js): the gear's cards and this expedition's techniques.
    deck: deckList(game), deckSize: deckSize(game),
    aside: asideList(game), asideMax: ASIDE_MAX, asidePlace: asidePlace(game), asideAway: awayReason(game),
    // A proof still applies when every copy was set aside and deckList omits it.
    proven: provenTechniques(game),
    cut: { ...(p.deck?.cut ?? {}) },
    deckBuilds: activeDeckBuilds(game),
  };
}
